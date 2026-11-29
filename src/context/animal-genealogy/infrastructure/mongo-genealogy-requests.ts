import {
  HttpException,
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type ClientSession, type Connection, mongo } from 'mongoose';
import {
  FLOW_REQUIREMENTS,
  type FlowCollection,
} from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { DomainError } from '../../shared/domain/DomainError';
import { ForbiddenError } from '../../shared/domain/errors/ForbiddenError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import type { NotificationRecord } from '../../notification/domain/notification';
import type { PushOutbox } from '../../notification/domain/notification-push';
import {
  genealogyResolutionNotices,
  receivedGenealogyNotice,
} from '../domain/genealogy-notices';
import {
  genealogyExpiresAt,
  genealogyOutcome,
  genealogyRequestState,
  type GenealogyAction,
  type GenealogyDirection,
  type GenealogyOwnerStamp,
  type GenealogyRequest,
  type GenealogyRequestCursor,
  type GenealogyRequestInput,
  type GenealogyRequestStore,
} from '../domain/genealogy-request';
import {
  registeredLink,
  type GenealogyAnimal,
} from '../domain/registered-genealogy';
import { MongoRegisteredGenealogy } from './mongo-registered-genealogy';

const requests: FlowCollection = {
  name: 'animal_genealogy_requests',
  management: 'OWNED',
  indexes: [
    {
      id: 'GENEALOGY_REQUEST_OUTGOING',
      key: { senderId: 1, createdAt: -1, _id: -1 },
    },
    {
      id: 'GENEALOGY_REQUEST_INCOMING',
      key: { recipientId: 1, createdAt: -1, _id: -1 },
    },
    {
      id: 'GENEALOGY_REQUEST_EXPIRY',
      key: { status: 1, expiresAt: 1, _id: 1 },
    },
    {
      id: 'GENEALOGY_REQUEST_ACTIVE_LINK',
      key: { activeLinkId: 1 },
      unique: true,
      sparse: true,
    },
    {
      id: 'GENEALOGY_REQUEST_SOURCE',
      key: { 'source.animalId': 1, status: 1 },
    },
    {
      id: 'GENEALOGY_REQUEST_TARGET',
      key: { 'target.animalId': 1, status: 1 },
    },
  ],
};
const read = { collation: { locale: 'simple' }, maxTimeMS: 5000 } as const;
const majority = {
  ...read,
  readPreference: 'primary',
  readConcern: { level: 'majority' },
} as const;
const writeConcern = { w: 'majority' } as const;
const unavailable = () =>
  new ServiceUnavailableException(
    'The genealogy request outcome could not be confirmed',
  );
const duplicateKey = (error: unknown) =>
  error instanceof mongo.MongoServerError && error.code === 11000;
type AnimalRow = GenealogyAnimal & { sex?: string };
type OwnerRow = GenealogyOwnerStamp & { animalId: string };
type Resolution = Pick<GenealogyRequest, 'status' | 'closureReason'>;

@Injectable()
export class MongoGenealogyRequests
  implements GenealogyRequestStore, OnModuleInit
{
  private readonly logger = new Logger(MongoGenealogyRequests.name);
  private prepared = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly graph: MongoRegisteredGenealogy,
  ) {}

  async onModuleInit() {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [requests.name, 'notifications', 'notification_outbox'],
      this.logger,
      'genealogy-requests',
      [requests, ...FLOW_REQUIREMENTS],
    );
  }

  async create(
    actorId: string,
    requestId: string,
    input: GenealogyRequestInput,
  ) {
    const rows = this.rows();
    try {
      return await this.transaction(async (session) => {
        const previous = await rows.findOne(
          { _id: requestId, senderId: actorId },
          { session },
        );
        if (previous)
          return {
            row: await this.replay(previous, input, session),
            created: false,
          };

        const ids = [input.animalId, input.relativeAnimalId];
        const animals = await this.animals(ids, session);
        const source = animals.get(input.animalId);
        const target = animals.get(input.relativeAnimalId);
        if (!source || !target)
          throw new ResourceNotFoundError(
            'One of the genealogy animals was not found',
          );
        if (source.ownerId !== actorId)
          throw new ForbiddenError(
            'The source animal does not belong to the user',
          );
        if (source.ownerId === target.ownerId)
          throw new ConflictError(
            'Use a direct link for animals of the same owner',
          );
        const owners = await this.owners(ids, session);
        const sourceOwner = owners.get(source.id);
        const targetOwner = owners.get(target.id);
        if (!sourceOwner || !targetOwner) throw unavailable();
        await this.fenceOwners(animals, owners, session);

        const now = new Date();
        const at = now.toISOString();
        const link = this.buildLink(source, target, input.relationship, at);
        if (await this.graph.hasLink(link._id, session))
          throw new ConflictError('This genealogy relationship already exists');
        const pending = await rows.findOne(
          { activeLinkId: link._id, status: 'PENDING' },
          { session },
        );
        if (pending) {
          const state = genealogyRequestState(pending, at, owners);
          if (state.status === 'PENDING')
            throw new ConflictError(
              'There is already a pending request for this relationship',
            );
          await this.resolve(pending, state, at, session);
        }
        const row: GenealogyRequest = {
          _id: requestId,
          senderId: actorId,
          recipientId: target.ownerId,
          source: {
            animalId: source.id,
            name: source.name,
            code: source.code,
            ...sourceOwner,
          },
          target: {
            animalId: target.id,
            name: target.name,
            code: target.code,
            ...targetOwner,
          },
          relationship: input.relationship,
          link,
          activeLinkId: link._id,
          status: 'PENDING',
          createdAt: at,
          expiresAt: genealogyExpiresAt(now),
        };
        await rows.insertOne(row, { session });
        const { received, outbox } = receivedGenealogyNotice(row);
        await this.notices().insertOne(received, { session });
        await this.db()
          .collection<PushOutbox>('notification_outbox')
          .insertOne(outbox, { session });
        return { row, created: true };
      });
    } catch (error) {
      if (!duplicateKey(error)) throw error;
      const previous = await rows.findOne(
        { _id: requestId, senderId: actorId },
        majority,
      );
      if (previous)
        return { row: await this.replay(previous, input), created: false };
      throw new ConflictError(
        'There is already a pending request for this relationship',
      );
    }
  }

  async find(actorId: string, requestId: string) {
    const row = await this.participantRequest(actorId, requestId);
    const [visible] = await this.readCurrentStates(
      [row],
      new Date().toISOString(),
    );
    return visible;
  }

  async list(
    actorId: string,
    direction: GenealogyDirection,
    limit: number,
    after?: GenealogyRequestCursor,
  ) {
    const owner =
      direction === 'OUTGOING'
        ? { senderId: actorId }
        : { recipientId: actorId };
    const page = await this.rows()
      .find(
        {
          ...owner,
          ...(after && {
            $or: [
              { createdAt: { $lt: after.at } },
              { createdAt: after.at, _id: { $lt: after.id } },
            ],
          }),
        },
        majority,
      )
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray();
    return this.readCurrentStates(page, new Date().toISOString());
  }

  async act(actorId: string, requestId: string, action: GenealogyAction) {
    return this.transaction(async (session) => {
      const row = await this.participantRequest(actorId, requestId, session);
      if (actorId !== (action === 'CANCEL' ? row.senderId : row.recipientId))
        throw new ForbiddenError(
          'This participant cannot perform the requested genealogy action',
        );
      if (row.status !== 'PENDING') return row;
      const ids = [row.source.animalId, row.target.animalId];
      const owners = await this.owners(ids, session);
      const at = new Date().toISOString();
      const state = genealogyRequestState(row, at, owners);
      if (state.status !== 'PENDING')
        return this.resolve(row, state, at, session);

      const animals = await this.animals(ids, session);
      await this.fenceOwners(animals, owners, session);
      const decisionAt = new Date().toISOString();
      if (row.expiresAt <= decisionAt)
        return this.resolve(row, { status: 'EXPIRED' }, decisionAt, session);
      if (action === 'ACCEPT') {
        const source = animals.get(row.source.animalId)!;
        const target = animals.get(row.target.animalId)!;
        const link = this.buildLink(
          source,
          target,
          row.relationship,
          decisionAt,
        );
        if (
          link._id !== row.link._id ||
          link.parentRole !== row.link.parentRole
        )
          throw new ConflictError(
            'The proposed relationship changed while pending',
          );
        await this.graph.saveLinkInTransaction(link, session, this.connection);
      }
      return this.resolve(
        row,
        { status: genealogyOutcome[action] },
        decisionAt,
        session,
      );
    });
  }

  async expireBatch(limit: number): Promise<void> {
    await this.transaction((session) =>
      this.expireMatching({}, new Date().toISOString(), session, limit),
    );
  }

  async closeForOwnershipChange(
    animalId: string,
    at: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw new ConflictError(
        'Genealogy request closure requires the transfer ownership transaction',
      );
    const filter = {
      status: 'PENDING' as const,
      $or: [{ 'source.animalId': animalId }, { 'target.animalId': animalId }],
    };
    await this.expireMatching(filter, at, session);
    await this.rows().updateMany(
      { ...filter, expiresAt: { $gt: at } },
      {
        $set: {
          status: 'CANCELLED',
          closureReason: 'OWNER_CHANGED',
          resolvedAt: at,
        },
        $unset: { activeLinkId: '' },
      },
      { session },
    );
  }

  private async expireMatching(
    filter: mongo.Filter<GenealogyRequest>,
    at: string,
    session: ClientSession,
    limit?: number,
  ) {
    const dueFilter = {
      ...filter,
      status: 'PENDING' as const,
      expiresAt: { $lte: at },
    };
    const cursor = this.rows()
      .find(dueFilter, { ...read, session })
      .sort({ expiresAt: 1, _id: 1 });
    const due = await (limit ? cursor.limit(limit) : cursor).toArray();
    if (!due.length) return;
    const result = await this.rows().updateMany(
      { ...dueFilter, _id: { $in: due.map(({ _id }) => _id) } },
      {
        $set: { status: 'EXPIRED', resolvedAt: at },
        $unset: { activeLinkId: '' },
      },
      { session },
    );
    if (result.modifiedCount !== due.length)
      throw new ConflictError('The expiring genealogy requests changed');
    await this.notices().insertMany(
      due.flatMap((row) => genealogyResolutionNotices(row, 'EXPIRED', at)),
      { session },
    );
  }

  async fencePendingPush(
    requestId: string,
    recipientId: string,
    animalId: string,
    createdAt: string,
    at: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw unavailable();
    const filter = {
      _id: requestId,
      recipientId,
      'target.animalId': animalId,
      createdAt,
      status: 'PENDING' as const,
      expiresAt: { $gt: at },
    };
    const row = await this.rows().findOne(filter, { session });
    if (!row) return false;
    const ids = [row.source.animalId, row.target.animalId];
    const owners = await this.owners(ids, session);
    if (genealogyRequestState(row, at, owners).status !== 'PENDING')
      return false;
    for (const animalId of ids.sort()) {
      const owner = owners.get(animalId)!;
      const changed = await this.controls().updateOne(
        { animalId, ...owner },
        { $inc: { genealogyRequestRevision: 1 } },
        { session },
      );
      if (changed.modifiedCount !== 1) throw unavailable();
    }
    const pending = await this.rows().updateOne(
      filter,
      { $inc: { inboundPushRevision: 1 } },
      { session },
    );
    if (pending.modifiedCount !== 1) throw unavailable();
    return true;
  }

  private async replay(
    row: GenealogyRequest,
    input: GenealogyRequestInput,
    session?: ClientSession,
  ) {
    if (
      row.source.animalId !== input.animalId ||
      row.target.animalId !== input.relativeAnimalId ||
      row.relationship !== input.relationship
    )
      throw new ConflictError(
        'Idempotency-Key is already used for another genealogy request',
      );
    const [visible] = await this.readCurrentStates(
      [row],
      new Date().toISOString(),
      session,
    );
    return visible;
  }

  private async participantRequest(
    actorId: string,
    requestId: string,
    session?: ClientSession,
  ) {
    const row = await this.rows().findOne(
      {
        _id: requestId,
        $or: [{ senderId: actorId }, { recipientId: actorId }],
      },
      session ? { session } : majority,
    );
    if (!row)
      throw new ResourceNotFoundError('The genealogy request was not found');
    return row;
  }

  private async readCurrentStates(
    rows: GenealogyRequest[],
    at: string,
    session?: ClientSession,
  ) {
    const ids = rows.flatMap((row) =>
      row.status === 'PENDING' && row.expiresAt > at
        ? [row.source.animalId, row.target.animalId]
        : [],
    );
    const owners = ids.length
      ? await this.owners(ids, session)
      : new Map<string, GenealogyOwnerStamp>();
    return rows.map((row) => ({
      ...row,
      ...genealogyRequestState(row, at, owners),
    }));
  }

  private async resolve(
    row: GenealogyRequest,
    state: Resolution,
    at: string,
    session: ClientSession,
  ) {
    const update = await this.rows().updateOne(
      { _id: row._id, status: 'PENDING' },
      {
        $set: { ...state, resolvedAt: at },
        $unset: { activeLinkId: '' },
      },
      { session },
    );
    if (update.modifiedCount !== 1)
      throw new ConflictError('The genealogy request was already resolved');
    const notices = genealogyResolutionNotices(row, state.status, at);
    if (notices.length) await this.notices().insertMany(notices, { session });
    return { ...row, ...state, resolvedAt: at };
  }

  private buildLink(
    source: AnimalRow,
    target: AnimalRow,
    relationship: GenealogyRequestInput['relationship'],
    at: string,
  ) {
    return registeredLink(
      { id: source.id, sex: source.sex ?? '' },
      { id: target.id, sex: target.sex ?? '' },
      relationship,
      at,
    );
  }

  private async owners(ids: string[], session?: ClientSession) {
    const ownerRows = await this.controls()
      .find(
        { animalId: { $in: [...new Set(ids)] } },
        {
          ...(session ? { ...read, session } : majority),
          projection: { _id: 0, animalId: 1, ownerId: 1, ownershipVersion: 1 },
        },
      )
      .toArray();
    return new Map(
      ownerRows
        .filter(
          (row) =>
            Number.isSafeInteger(row.ownershipVersion) &&
            row.ownershipVersion > 0,
        )
        .map(({ animalId, ownerId, ownershipVersion }) => [
          animalId,
          { ownerId, ownershipVersion },
        ]),
    );
  }

  private async animals(ids: string[], session: ClientSession) {
    const rows = await this.db()
      .collection<AnimalRow>('animals')
      .find(
        { id: { $in: ids } },
        {
          ...read,
          session,
          projection: { _id: 0, id: 1, name: 1, code: 1, ownerId: 1, sex: 1 },
        },
      )
      .toArray();
    return new Map(rows.map((row) => [row.id, row]));
  }

  private async fenceOwners(
    animals: ReadonlyMap<string, AnimalRow>,
    owners: ReadonlyMap<string, GenealogyOwnerStamp>,
    session: ClientSession,
  ) {
    if (animals.size !== 2 || owners.size !== 2) throw unavailable();
    for (const id of [...animals.keys()].sort()) {
      const owner = owners.get(id);
      if (!owner || animals.get(id)?.ownerId !== owner.ownerId)
        throw unavailable();
      // A read alone would allow a transfer and a genealogy approval to commit concurrently.
      const written = await this.controls().updateOne(
        {
          animalId: id,
          ...owner,
          transferLock: { $exists: false },
        },
        { $inc: { genealogyRequestRevision: 1 } },
        { session },
      );
      if (written.modifiedCount !== 1)
        throw new ConflictError(
          'One of the animals is temporarily reserved for transfer',
        );
    }
  }

  private async transaction<T>(work: (session: ClientSession) => Promise<T>) {
    this.db();
    try {
      return await this.connection.transaction(work, {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        writeConcern,
      });
    } catch (error) {
      if (
        error instanceof DomainError ||
        error instanceof HttpException ||
        duplicateKey(error)
      )
        throw error;
      throw unavailable();
    }
  }

  private rows() {
    return this.db().collection<GenealogyRequest>(requests.name);
  }

  private notices() {
    return this.db().collection<NotificationRecord>('notifications');
  }

  private controls() {
    return this.db().collection<
      OwnerRow & { transferLock?: unknown; genealogyRequestRevision?: number }
    >('animal_ownership_controls');
  }

  private db() {
    if (!this.prepared || !this.connection.db) throw unavailable();
    return this.connection.db;
  }
}
