import {
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';
import type { FlowCollection } from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import type { ArchiveDefinition } from '../../animal-transfer/domain/ownership-archive';
import {
  AnimalOwnershipPeriodStatus,
  type AnimalOwnershipPeriodEntity,
} from '../../animal-transfer/infrastructure/persistence/mongo/animal-ownership.schema';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import {
  FAMILY_BRANCH_COLLECTION,
  type FamilyBranch,
} from '../domain/family-branch';
import {
  registeredLinkId,
  registeredLinkView,
  type GenealogyAnimal,
  type GenealogyAnimalSummary,
  type RegisteredGenealogyLink,
  type RegisteredGenealogyLinkView,
  type RegisteredGenealogyStore,
} from '../domain/registered-genealogy';

const registeredLinks: FlowCollection = {
  name: 'animal_genealogy_registered_links',
  management: 'OWNED',
  indexes: [
    { id: 'GENEALOGY_REGISTERED_LEFT', key: { leftId: 1, _id: 1 } },
    { id: 'GENEALOGY_REGISTERED_RIGHT', key: { rightId: 1, _id: 1 } },
  ],
};
const historyRowId = (periodId: string, linkId: string) =>
  `${periodId}:${linkId}`;
const mutationGuard = 'GRAPH_TOPOLOGY';
const readOptions = {
  collation: { locale: 'simple' },
  maxTimeMS: 5000,
} as const;
const majorityRead = {
  ...readOptions,
  readPreference: 'primary',
  readConcern: { level: 'majority' },
} as const;
const lookupProjection = {
  _id: 0,
  id: 1,
  name: 1,
  code: 1,
  ownerId: 1,
  profilePictureUrl: 1,
} as const;
const summaryProjection = { _id: 0, id: 1, name: 1, code: 1 } as const;

type ArchivedRegisteredLink = {
  _id: string;
  periodId: string;
  kind: 'REGISTERED_LINK';
  link: RegisteredGenealogyLinkView;
};

@Injectable()
export class MongoRegisteredGenealogy
  implements RegisteredGenealogyStore, OnModuleInit
{
  private readonly logger = new Logger(MongoRegisteredGenealogy.name);
  private prepared = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit() {
    const db = this.connection.db;
    const prepared = await prepareTransferFlowStorage(
      db,
      [registeredLinks.name],
      this.logger,
      'registered-genealogy',
      [registeredLinks],
    );
    if (!prepared || !db) return;
    try {
      await db
        .collection<{ _id: string; revision: number }>(registeredLinks.name)
        .updateOne(
          { _id: mutationGuard },
          { $setOnInsert: { revision: 0 } },
          {
            upsert: true,
            writeConcern: { w: 'majority' },
          },
        );
      this.prepared = true;
    } catch {
      this.logger.warn('registered-genealogy-topology-preparation-failed');
    }
  }

  findAnimalByCode(code: string): Promise<GenealogyAnimal | null> {
    return this.db()
      .collection<GenealogyAnimal>('animals')
      .findOne({ code }, { ...majorityRead, projection: lookupProjection });
  }

  findAnimalsByCodePrefix(
    prefix: string,
    excludeAnimalId: string,
    limit: number,
  ): Promise<GenealogyAnimal[]> {
    // In simple collation, ':' sorts immediately after the final ASCII digit.
    return this.db()
      .collection<GenealogyAnimal>('animals')
      .find(
        {
          code: { $gte: prefix, $lt: `${prefix}:` },
          id: { $ne: excludeAnimalId },
        },
        { ...majorityRead, projection: lookupProjection },
      )
      .sort({ code: 1 })
      .limit(limit)
      .toArray();
  }

  async saveLink(
    link: RegisteredGenealogyLink,
    family?: Parameters<RegisteredGenealogyStore['saveLink']>[1],
  ): ReturnType<RegisteredGenealogyStore['saveLink']> {
    try {
      return await this.connection.transaction(
        async (session) => {
          await this.lockTopology(session, this.connection);
          if (family && !(await this.hasLink(family.partnerLinkId, session)))
            throw new ConflictError(
              'The parents must be a confirmed genealogy pair',
            );
          const primary = await this.saveLinkWithTopologyLock(link, session);
          if (!family) return primary;
          const secondary = await this.saveLinkWithTopologyLock(
            family.secondParentLink,
            session,
          );
          return {
            link: primary.link,
            created: primary.created || secondary.created,
          };
        },
        {
          readPreference: 'primary',
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
        },
      );
    } catch (error) {
      if (
        error instanceof ConflictError ||
        error instanceof ServiceUnavailableException
      )
        throw error;
      throw new ServiceUnavailableException(
        'The genealogy link outcome could not be verified; retry the same link',
      );
    }
  }

  hasConfirmedPartnerPair(
    animalId: string,
    partnerId: string,
  ): Promise<boolean> {
    const [leftId, rightId] = [animalId, partnerId].sort();
    return this.hasLink(registeredLinkId(leftId, rightId, 'PARTNER'));
  }

  async hasConfirmedConnection(animalId: string, relativeId: string) {
    const [left, right] = [animalId, relativeId].sort();
    const ids = [
      registeredLinkId(left, right, 'SIBLING'),
      registeredLinkId(left, right, 'PARTNER'),
      registeredLinkId(animalId, relativeId, 'PARENT'),
      registeredLinkId(relativeId, animalId, 'PARENT'),
    ];
    const options = { ...majorityRead, projection: { _id: 1 } };
    const db = this.db();
    const link = await db
      .collection<RegisteredGenealogyLink>(registeredLinks.name)
      .findOne({ _id: { $in: ids } }, options);
    if (link) return true;

    // A completed family branch can contain a pair without a separate PARTNER link.
    const branch = await db
      .collection<FamilyBranch>(FAMILY_BRANCH_COLLECTION)
      .findOne(
        {
          'root.type': 'REGISTERED',
          'partner.type': 'REGISTERED',
          $or: [
            { 'root.id': animalId, 'partner.id': relativeId },
            { 'root.id': relativeId, 'partner.id': animalId },
          ],
        },
        options,
      );
    return !!branch;
  }

  async hasLink(id: string, session?: ClientSession) {
    const existing = await this.db()
      .collection<RegisteredGenealogyLink>(registeredLinks.name)
      .findOne(
        { _id: id },
        { ...(session ? { session } : majorityRead), projection: { _id: 1 } },
      );
    return !!existing;
  }

  async saveLinkInTransaction(
    link: RegisteredGenealogyLink,
    session: ClientSession,
    connection: Connection,
  ): ReturnType<RegisteredGenealogyStore['saveLink']> {
    await this.lockTopology(session, connection);
    return this.saveLinkWithTopologyLock(link, session);
  }

  async saveFamilyLinksInTransaction(
    links: RegisteredGenealogyLink[],
    allowedParents: string[],
    session: ClientSession,
    connection: Connection,
  ) {
    await this.lockTopology(session, connection);
    if (links.length) {
      const childIds = [...new Set(links.map((link) => link.rightId))];
      const outsideParent = await this.db()
        .collection<RegisteredGenealogyLink>(registeredLinks.name)
        .findOne(
          {
            kind: 'PARENT',
            leftId: { $nin: allowedParents },
            rightId: { $in: childIds },
          },
          { ...readOptions, session, projection: { _id: 1 } },
        );
      if (outsideParent)
        throw new ConflictError(
          'A child has a parent outside the selected family branch',
        );
    }
    for (const link of links)
      await this.saveLinkWithTopologyLock(link, session);
  }

  private async lockTopology(session: ClientSession, connection: Connection) {
    if (this.connection !== connection || !session.inTransaction())
      throw new ConflictError(
        'Registered genealogy requires the application transaction',
      );
    // Disjoint new edges can form a cycle together. Order all graph mutations before reading reachability.
    const lock = await this.db()
      .collection<{ _id: string; revision: number }>(registeredLinks.name)
      .updateOne(
        { _id: mutationGuard },
        { $inc: { revision: 1 } },
        { session },
      );
    if (lock.modifiedCount !== 1)
      throw new ServiceUnavailableException(
        'Registered genealogy topology is unavailable',
      );
  }

  private async saveLinkWithTopologyLock(
    link: RegisteredGenealogyLink,
    session: ClientSession,
  ): ReturnType<RegisteredGenealogyStore['saveLink']> {
    const links = this.db().collection<RegisteredGenealogyLink>(
      registeredLinks.name,
    );
    const existing = await links.findOne({ _id: link._id }, { session });
    if (existing) {
      if (
        existing.kind !== link.kind ||
        existing.leftId !== link.leftId ||
        existing.rightId !== link.rightId ||
        (link.parentRole !== undefined &&
          existing.parentRole !== link.parentRole)
      )
        throw new ConflictError(
          'A different relationship already exists for these animals',
        );
      return { link: existing, created: false };
    }
    if (link.kind === 'PARENT') {
      const branch = await this.db()
        .collection<FamilyBranch>(FAMILY_BRANCH_COLLECTION)
        .findOne(
          { 'children.id': link.rightId },
          { ...readOptions, session, projection: { root: 1, partner: 1 } },
        );
      if (
        branch &&
        branch.root.id !== link.leftId &&
        (branch.partner?.type !== 'REGISTERED' ||
          branch.partner.id !== link.leftId)
      )
        throw new ConflictError(
          'Add or change a parent through the family branch',
        );
      await this.assertNoCycle(link, session);
    }
    await links.insertOne(link, { session });
    return { link, created: true };
  }

  private async assertNoCycle(
    link: RegisteredGenealogyLink,
    session: ClientSession,
  ) {
    const seen = new Set([link.rightId]);
    const frontier = [link.rightId];
    const links = this.db().collection<RegisteredGenealogyLink>(
      registeredLinks.name,
    );
    for (let offset = 0; offset < frontier.length; ) {
      const parents = frontier.slice(offset, offset + 50);
      offset += parents.length;
      const descendants = links.find(
        { leftId: { $in: parents }, kind: 'PARENT' },
        {
          ...readOptions,
          session,
          projection: { rightId: 1 },
        },
      );
      for await (const edge of descendants) {
        if (edge.rightId === link.leftId)
          throw new ConflictError(
            'This parental relationship would create a genealogy cycle',
          );
        if (!seen.has(edge.rightId)) {
          seen.add(edge.rightId);
          frontier.push(edge.rightId);
        }
      }
    }
  }

  async listLinks(animalId: string, limit: number, after?: string) {
    return this.readLinks(animalId, limit, after);
  }

  async listArchivedLinks(periodId: string, limit: number, after?: string) {
    const rows = await this.db()
      .collection<ArchivedRegisteredLink>('animal_genealogy_history')
      .find(
        {
          periodId,
          kind: 'REGISTERED_LINK',
          ...(after && { _id: { $gt: historyRowId(periodId, after) } }),
        },
        majorityRead,
      )
      .sort({ _id: 1 })
      .limit(limit)
      .toArray();
    return rows.map(({ link }) => link);
  }

  async captureForPeriod(
    archive: ArchiveDefinition,
    session: ClientSession,
    connection: Connection,
  ) {
    if (this.connection !== connection || !session.inTransaction())
      throw new ConflictError(
        'Registered genealogy must use the transfer ownership transaction',
      );
    const history = this.db().collection<ArchivedRegisteredLink>(
      'animal_genealogy_history',
    );
    let after: string | undefined;
    for (;;) {
      const page = await this.readLinks(archive.animalId, 50, after, session);
      if (!page.length) return;
      await history.insertMany(
        page.map((link) => ({
          _id: historyRowId(archive.periodId, link.id),
          periodId: archive.periodId,
          kind: 'REGISTERED_LINK' as const,
          link,
        })),
        { session },
      );
      after = page[page.length - 1].id;
    }
  }

  private async readLinks(
    animalId: string,
    limit: number,
    after?: string,
    session?: ClientSession,
  ) {
    const db = this.db();
    const options = session ? { ...readOptions, session } : majorityRead;
    const links = await db
      .collection<RegisteredGenealogyLink>(registeredLinks.name)
      .find(
        {
          $or: [{ leftId: animalId }, { rightId: animalId }],
          ...(after && { _id: { $gt: after } }),
        },
        options,
      )
      .sort({ _id: 1 })
      .limit(limit)
      .toArray();
    if (!links.length) return [];
    const ids = links.map((link) =>
      link.leftId === animalId ? link.rightId : link.leftId,
    );
    const animals = await db
      .collection<GenealogyAnimalSummary>('animals')
      .find({ id: { $in: ids } }, { ...options, projection: summaryProjection })
      .toArray();
    const byId = new Map(animals.map((animal) => [animal.id, animal]));
    return links.map((link, index) =>
      registeredLinkView(animalId, link, byId.get(ids[index])),
    );
  }

  async findConnectedAnimalSummaries(ids: readonly string[], actor: string) {
    const db = this.db();
    const animals = await db
      .collection<GenealogyAnimal>('animals')
      .find(
        { id: { $in: ids } },
        {
          ...majorityRead,
          projection: { ...summaryProjection, ownerId: 1 },
        },
      )
      .toArray();
    const foreign = animals.filter(({ ownerId }) => ownerId !== actor);
    const previousPeriod =
      foreign.length &&
      (await db
        .collection<AnimalOwnershipPeriodEntity>('animal_ownership_periods')
        .findOne(
          {
            animalId: { $in: foreign.map(({ id }) => id) },
            ownerId: actor,
            status: AnimalOwnershipPeriodStatus.Closed,
          },
          { ...majorityRead, projection: { _id: 1 } },
        ));
    if (previousPeriod) return [];
    return animals.map(({ id, name, code }) => ({ id, name, code }));
  }

  private db() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException(
        'Registered genealogy storage is unavailable',
      );
    return this.connection.db;
  }
}
