import {
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type ClientSession, type Connection, mongo } from 'mongoose';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { type FlowCollection } from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import {
  archiveHash,
  type ArchiveDefinition,
} from '../../animal-transfer/domain/ownership-archive';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import { DomainError } from '../../shared/domain/DomainError';
import type {
  ArchivedManualRelative,
  ManualGenealogyCut,
  ManualGenealogyHistory,
  ManualGenealogyHistoryStore,
} from '../domain/manual-genealogy-history';
import {
  NO_MANUAL_PHOTO,
  type ManualRelativePhoto,
} from '../domain/manual-relative-photo';
import {
  type ManualRelativeProfile,
  type ManualRelativeRecord,
  type ManualRelativeStore,
} from '../domain/manual-relative';
import { MongoRegisteredGenealogy } from './mongo-registered-genealogy';

const manualRelatives: FlowCollection = {
  name: 'animal_genealogy_manual_relatives',
  management: 'OWNED',
  indexes: [{ id: 'GENEALOGY_MANUAL_TREE_PAGE', key: { animalId: 1, _id: 1 } }],
};
const manualHistory: FlowCollection = {
  name: 'animal_genealogy_history',
  management: 'OWNED',
  indexes: [
    {
      id: 'GENEALOGY_HISTORY_PERIOD_PAGE',
      key: { periodId: 1, kind: 1, _id: 1 },
    },
  ],
};
const historyRowId = (periodId: string, relativeId: string) =>
  `${periodId}:${relativeId}`;
const readOptions = {
  readPreference: 'primary',
  readConcern: { level: 'majority' },
  maxTimeMS: 5000,
  collation: { locale: 'simple' },
} as const;
const transactionOptions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
} as const;
const active = { removedAt: { $exists: false } } as const;

@Injectable()
export class MongoManualRelatives
  implements ManualRelativeStore, ManualGenealogyHistoryStore, OnModuleInit
{
  private readonly logger = new Logger(MongoManualRelatives.name);
  private prepared = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly registered: MongoRegisteredGenealogy,
  ) {}

  async onModuleInit(): Promise<void> {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [manualRelatives.name, manualHistory.name],
      this.logger,
      'animal-genealogy',
      [manualRelatives, manualHistory],
    );
  }

  async find(
    animalId: string,
    id: string,
    session?: ClientSession,
  ): Promise<ManualRelativeRecord | null> {
    return this.collection().findOne(
      { animalId, _id: id, ...active },
      session ? { session, maxTimeMS: readOptions.maxTimeMS } : readOptions,
    );
  }

  async list(
    animalId: string,
    limit: number,
    after?: string,
    scope: 'TREE' | 'TRANSFER' = 'TREE',
  ): Promise<ManualRelativeRecord[]> {
    return this.collection()
      .find(
        {
          animalId,
          ...active,
          ...(scope === 'TREE' && { detachedPartner: { $exists: false } }),
          ...(after && { _id: { $gt: after } }),
        },
        readOptions,
      )
      .sort({ _id: 1 })
      .limit(limit)
      .toArray();
  }

  findSummaries(ids: readonly string[], session?: ClientSession) {
    return this.collection()
      .find(
        { _id: { $in: [...ids] }, ...active },
        {
          ...readOptions,
          ...(session && { session }),
          projection: {
            _id: 1,
            animalId: 1,
            name: 1,
            birthDate: 1,
            sex: 1,
            unknownBirthDate: 1,
            approximateAgeMinMonths: 1,
            approximateAgeMaxMonths: 1,
            approximateAgeMonths: 1,
          },
        },
      )
      .toArray();
  }

  async creatorId(relative: ManualRelativeRecord): Promise<string | null> {
    if (relative.createdByUserId) return relative.createdByUserId;
    const { _id, animalId, relationship, createdAt } = relative;
    if (relationship === 'CHILD') {
      const requests = await this.database()
        .collection<{ senderId: string }>('animal_genealogy_requests')
        .find(
          {
            'source.animalId': animalId,
            status: 'ACCEPTED',
            'familyChild.manual._id': _id,
            'familyChild.manual.animalId': animalId,
          },
          { ...readOptions, projection: { _id: 0, senderId: 1 } },
        )
        .limit(2)
        .toArray();
      if (requests.length)
        return requests.length === 1 ? (requests[0].senderId ?? null) : null;
    }
    const timestamp = Date.parse(createdAt);
    if (
      !Number.isFinite(timestamp) ||
      new Date(timestamp).toISOString() !== createdAt
    )
      return null;
    const periods = await this.database()
      .collection<{ ownerId: string }>('animal_ownership_periods')
      .find(
        {
          animalId,
          startedAtKnown: true,
          startedAt: { $lt: createdAt },
          $or: [
            { status: 'ACTIVE', endedAt: { $exists: false } },
            { status: 'CLOSED', endedAt: { $gt: createdAt } },
          ],
        },
        { ...readOptions, projection: { _id: 0, ownerId: 1 } },
      )
      .limit(2)
      .toArray();
    return periods.length === 1 ? (periods[0].ownerId ?? null) : null;
  }

  async tutorName(creatorId: string): Promise<string | null> {
    const tutor = await this.database()
      .collection<{ id: string; name?: string }>('users')
      .findOne(
        { id: creatorId },
        { ...readOptions, projection: { _id: 0, name: 1 } },
      );
    return typeof tutor?.name === 'string' ? tutor.name.trim() || null : null;
  }

  updateProfile(
    current: ManualRelativeRecord,
    profile: ManualRelativeProfile,
    creatorId: string | null,
  ) {
    const fields = Object.entries(profile);
    const present = Object.fromEntries(
      fields.filter(([, value]) => value !== undefined),
    );
    const cleared = Object.fromEntries(
      fields
        .filter(([, value]) => value === undefined)
        .map(([field]) => [field, ''] as const),
    );
    return this.collection().findOneAndUpdate(
      {
        _id: current._id,
        animalId: current.animalId,
        ...active,
        createdByUserId: current.createdByUserId ?? { $exists: false },
        detailsRevision: current.detailsRevision ?? { $exists: false },
      },
      {
        $set: { ...present, ...(creatorId && { createdByUserId: creatorId }) },
        $inc: { detailsRevision: 1 },
        ...(Object.keys(cleared).length && { $unset: cleared }),
      },
      {
        writeConcern: { w: 'majority' },
        collation: readOptions.collation,
        returnDocument: 'after',
      },
    );
  }

  async save(
    relative: ManualRelativeRecord,
    manualDependencies: readonly string[] = [],
    registeredPartnerId?: string,
  ) {
    let created = false;
    try {
      created =
        manualDependencies.length || registeredPartnerId
          ? await this.connection.transaction(async (session) => {
              if (manualDependencies.length)
                await this.lockTree(relative.animalId, session);
              for (const id of new Set(manualDependencies))
                if (!(await this.find(relative.animalId, id, session)))
                  throw new ResourceNotFoundError(
                    'Genealogy anchor was not found in this tree',
                  );
              if (registeredPartnerId) {
                await this.registered.lockTopology(session, this.connection);
                if (
                  !(await this.registered.hasConfirmedPartnerPair(
                    relative.animalId,
                    registeredPartnerId,
                    session,
                  ))
                )
                  throw new ConflictError(
                    'The parents must be a confirmed genealogy pair',
                  );
                await this.registered.assertSameSpecies(
                  [relative.animalId, registeredPartnerId],
                  session,
                );
              }
              return this.upsertRelative(relative, session);
            }, transactionOptions)
          : await this.upsertRelative(relative);
    } catch (error) {
      if (error instanceof DomainError) throw error;
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000)
        throw new ServiceUnavailableException(
          'Manual relative outcome could not be confirmed; retry with the same Idempotency-Key',
        );
    }
    const record = await this.collection().findOne(
      { _id: relative._id, animalId: relative.animalId },
      readOptions,
    );
    if (!record)
      throw new ServiceUnavailableException(
        'Manual relative outcome could not be confirmed; retry with the same Idempotency-Key',
      );
    if (record.removedAt)
      throw new ConflictError(
        'The manual relative was removed; use a new Idempotency-Key',
      );
    return { record, created };
  }

  private async upsertRelative(
    relative: ManualRelativeRecord,
    session?: ClientSession,
  ) {
    const result = await this.collection().updateOne(
      { _id: relative._id },
      { $setOnInsert: relative },
      {
        upsert: true,
        ignoreUndefined: true,
        collation: readOptions.collation,
        ...(session ? { session } : { writeConcern: { w: 'majority' } }),
      },
    );
    return result.upsertedCount === 1;
  }

  async lockTree(animalId: string, session: ClientSession) {
    // Manual adds that reference existing nodes and removals must order their reads.
    const result = await this.database()
      .collection('animal_ownership_controls')
      .updateOne(
        { animalId, transferLock: { $exists: false } },
        { $inc: { genealogyRequestRevision: 1 } },
        { session },
      );
    if (result.modifiedCount !== 1)
      throw new ConflictError(
        'The genealogy tree is not available for changes',
      );
  }

  async retire(relative: ManualRelativeRecord, session: ClientSession) {
    const { _id, animalId, anchorId, relationship } = relative;
    const collection = this.collection();
    const scope = { animalId, ...active };
    const childrenOfPair = [
      { anchorId, familyPartnerId: _id, relationship: 'CHILD' as const },
      {
        anchorId: _id,
        familyPartnerId: anchorId,
        relationship: 'CHILD' as const,
      },
    ];
    const reparent = relationship === 'PARTNER';
    const dependent = await collection.findOne(
      {
        ...scope,
        $or: [{ anchorId: _id }, { familyPartnerId: _id }],
        ...(reparent && { $nor: childrenOfPair }),
      },
      { session, maxTimeMS: readOptions.maxTimeMS, projection: { _id: 1 } },
    );
    if (dependent)
      throw new ConflictError('Another relative depends on this manual node');

    if (reparent) {
      await collection.updateMany(
        { ...scope, $or: childrenOfPair },
        { $set: { anchorId }, $unset: { familyPartnerId: '' } },
        { session },
      );
    }
    await collection.updateOne(
      { ...scope, _id },
      { $set: { removedAt: new Date().toISOString() } },
      { session },
    );
  }

  async addFamilyRelative(
    relative: ManualRelativeRecord,
    session: ClientSession,
  ) {
    await this.collection().insertOne(relative, {
      session,
      ignoreUndefined: true,
    });
  }

  async setFamilyParents(
    relative: ManualRelativeRecord,
    parentIds: readonly string[],
    session: ClientSession,
  ) {
    const anchorId = parentIds.includes(relative.anchorId)
      ? relative.anchorId
      : parentIds[0];
    const other = parentIds.find((id) => id !== anchorId);
    const result = await this.collection().updateOne(
      {
        _id: relative._id,
        animalId: relative.animalId,
        relationship: 'CHILD',
        ...active,
      },
      {
        $set: { anchorId, ...(other && { familyPartnerId: other }) },
        ...(!other && { $unset: { familyPartnerId: '' } }),
      },
      { session },
    );
    if (!result.matchedCount)
      throw new ConflictError('A manual child in the family branch is missing');
  }

  async detachFamilyPartner(
    animalId: string,
    id: string,
    session: ClientSession,
  ) {
    const result = await this.collection().updateOne(
      { _id: id, animalId, relationship: 'PARTNER', ...active },
      { $set: { detachedPartner: true } },
      { session },
    );
    if (!result.matchedCount)
      throw new ConflictError(
        'A manual partner in the family branch is missing',
      );
  }

  async linkFamilyChildren(
    animalId: string,
    childIds: string[],
    partnerId: string,
    session: ClientSession,
  ) {
    if (!childIds.length) return;
    const result = await this.collection().updateMany(
      {
        animalId,
        ...active,
        _id: { $in: childIds },
        anchorId: animalId,
        relationship: 'CHILD',
      },
      { $set: { familyPartnerId: partnerId } },
      { session },
    );
    if (result.matchedCount !== childIds.length)
      throw new ConflictError('A manual child in the family branch is missing');
  }

  async replacePhoto(
    animalId: string,
    id: string,
    expectedRevision: string,
    photo: ManualRelativePhoto,
  ): Promise<boolean> {
    try {
      const result = await this.collection().updateOne(
        {
          animalId,
          _id: id,
          ...active,
          ...(expectedRevision === NO_MANUAL_PHOTO
            ? { photo: { $exists: false } }
            : { 'photo.revision': expectedRevision }),
        },
        { $set: { photo } },
        { writeConcern: { w: 'majority' }, collation: { locale: 'simple' } },
      );
      return result.modifiedCount === 1;
    } catch {
      throw new ServiceUnavailableException(
        'Photo update could not be confirmed; retry with the same Idempotency-Key',
      );
    }
  }

  async commitCut(
    planned: ManualGenealogyCut,
    archive: ArchiveDefinition,
    capturedAt: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (this.connection !== connection || !session.inTransaction())
      throw new ConflictError(
        'Genealogy must use the transfer ownership transaction',
      );
    if (archiveHash(planned.archive) !== archiveHash(archive))
      throw new ConflictError(
        'The genealogy cut belongs to another ownership period',
      );

    const live = this.collection();
    const entries = await live
      .find(
        { animalId: archive.animalId, ...active },
        {
          session,
          collation: { locale: 'simple' },
          maxTimeMS: 5000,
        },
      )
      .sort({ _id: 1 })
      .toArray();
    if (
      archiveHash(entries) !==
      archiveHash(planned.rows.map(({ source }) => source))
    )
      throw new ConflictError(
        'The genealogy tree changed after the cut was prepared',
      );
    if (
      planned.rows.some(({ source }) => source.photo) &&
      !(Date.parse(planned.retainUntil) > Date.parse(capturedAt))
    )
      throw new ConflictError(
        'The retained genealogy photo copies have expired',
      );

    const cut: ManualGenealogyHistory = {
      _id: archive.periodId,
      kind: 'CUT',
      ownerId: archive.ownerId,
      animalId: archive.animalId,
      archiveId: archive.id,
      capturedAt,
      periodId: archive.periodId,
    };
    const history = this.historyCollection();
    await history.insertOne(cut, { session });
    if (planned.rows.length) {
      await history.insertMany(
        planned.rows.map(({ source, archivedPhoto }) => ({
          _id: historyRowId(archive.periodId, source._id),
          kind: 'RELATIVE' as const,
          periodId: archive.periodId,
          relative: { ...source, photo: archivedPhoto },
        })),
        { session, ignoreUndefined: true },
      );
    }
    const updates = planned.rows.flatMap(({ source, recipientPhoto }) =>
      recipientPhoto && source.photo
        ? [
            {
              updateOne: {
                filter: {
                  _id: source._id,
                  animalId: archive.animalId,
                  'photo.revision': source.photo.revision,
                },
                update: { $set: { photo: recipientPhoto } },
              },
            },
          ]
        : [],
    );
    if (
      updates.length &&
      (await live.bulkWrite(updates, { session })).modifiedCount !==
        updates.length
    )
      throw new ConflictError(
        'The active genealogy photo changed during the transfer',
      );
  }

  async findCut(
    ownerId: string,
    periodId: string,
  ): Promise<ManualGenealogyHistory | null> {
    const cut = await this.historyCollection().findOne(
      { _id: periodId, ownerId, kind: 'CUT' },
      readOptions,
    );
    if (!cut || cut.kind !== 'CUT') return null;
    const closed = await this.database()
      .collection('animal_ownership_periods')
      .findOne(
        {
          id: periodId,
          animalId: cut.animalId,
          ownerId,
          archiveId: cut.archiveId,
          endedAt: cut.capturedAt,
          status: 'CLOSED',
        },
        { ...readOptions, projection: { _id: 1 } },
      );
    return closed ? cut : null;
  }

  async listArchived(periodId: string, limit: number, after?: string) {
    const rows = await this.historyCollection()
      .find(
        {
          periodId,
          kind: 'RELATIVE',
          'relative.detachedPartner': { $exists: false },
          ...(after && { _id: { $gt: historyRowId(periodId, after) } }),
        },
        readOptions,
      )
      .sort({ _id: 1 })
      .limit(limit)
      .toArray();
    return rows.flatMap((row) =>
      row.kind === 'RELATIVE' ? [row.relative] : [],
    );
  }

  async findArchived(periodId: string, relativeId: string) {
    const row = await this.historyCollection().findOne(
      {
        _id: historyRowId(periodId, relativeId),
        periodId,
        kind: 'RELATIVE',
      },
      readOptions,
    );
    return row?.kind === 'RELATIVE' ? row.relative : null;
  }

  private collection() {
    return this.database().collection<ManualRelativeRecord>(
      manualRelatives.name,
    );
  }

  private historyCollection() {
    return this.database().collection<
      ManualGenealogyHistory | ArchivedManualRelative
    >(manualHistory.name);
  }

  private database() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException('Genealogy storage is unavailable');
    return this.connection.db;
  }
}
