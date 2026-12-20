import {
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { animalLifeStatus } from '../../animal/domain/animal-life-status';
import type { ClientSession, Connection } from 'mongoose';
import type { FlowCollection } from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import type { ArchiveDefinition } from '../../animal-transfer/domain/ownership-archive';
import {
  AnimalOwnershipPeriodStatus,
  type AnimalOwnershipControlEntity,
  type AnimalOwnershipPeriodEntity,
} from '../../animal-transfer/infrastructure/persistence/mongo/animal-ownership.schema';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import type { NotificationRecord } from '../../notification/domain/notification';
import {
  GENEALOGY_ADDITION_PUSH_PROTOCOL,
  type PushOutbox,
} from '../../notification/domain/notification-push';
import {
  directSiblingNotice,
  genealogyOutbox,
} from '../domain/genealogy-notices';
import {
  FAMILY_BRANCH_COLLECTION,
  familyChildParentIds,
  openPartnerSlot,
  type FamilyBranch,
} from '../domain/family-branch';
import {
  assertSameGenealogySpecies,
  genealogyAnimalSummary,
  genealogyApproximateAge,
  registeredLinkIdentity,
  registeredLinkId,
  registeredLinkView,
  type ConnectedGenealogyAnimal,
  type GenealogyAnimal,
  type GenealogyOwnerPreview,
  type RegisteredGenealogyLink,
  type RegisteredGenealogyLinkView,
  type RegisteredGenealogyStore,
  type RegisteredRelationship,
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
export const animalLifeProjection = {
  isActive: 1,
  deactivationReason: 1,
  deathDate: 1,
  deactivatedAt: 1,
} as const;

const approximateAgeProjection = {
  unknownBirthDate: 1,
  approximateAgeMinMonths: 1,
  approximateAgeMaxMonths: 1,
} as const;

const lookupProjection = {
  _id: 0,
  id: 1,
  name: 1,
  code: 1,
  ownerId: 1,
  profilePictureUrl: 1,
  sex: 1,
  species: 1,
  birthDate: 1,
  ...approximateAgeProjection,
  ...animalLifeProjection,
} as const;
const summaryProjection = {
  _id: 0,
  id: 1,
  name: 1,
  code: 1,
  birthDate: 1,
  ...animalLifeProjection,
} as const;
const transactionOptions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
} as const;

type ArchivedRegisteredLink = {
  _id: string;
  periodId: string;
  kind: 'REGISTERED_LINK';
  link: RegisteredGenealogyLinkView;
};

type BranchRow = Omit<FamilyBranch, 'children'> & {
  _id: string;
  children?: FamilyBranch['children'];
};
type ReadableLink = Parameters<typeof registeredLinkView>[1];

function confirmedBranchPair(animalId: string, relativeId: string) {
  return {
    'root.type': 'REGISTERED',
    'partner.type': 'REGISTERED',
    partnershipEnded: { $ne: true as const },
    $or: [
      { 'root.id': animalId, 'partner.id': relativeId },
      { 'root.id': relativeId, 'partner.id': animalId },
    ],
  };
}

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

  async findOwnerPreviews(ownerIds: readonly string[]) {
    if (!ownerIds.length) return new Map<string, GenealogyOwnerPreview>();
    const users = await this.db()
      .collection<{ id: string; name?: string; email?: string }>('users')
      .find(
        { id: { $in: [...new Set(ownerIds)] } },
        { ...majorityRead, projection: { _id: 0, id: 1, name: 1, email: 1 } },
      )
      .toArray();
    return new Map(
      users.map(({ id, name, email }) => {
        const match =
          typeof email === 'string' &&
          /^([^@\s]+)@([^@\s]+)$/.exec(email.trim());
        const mask = (value: string) =>
          value.length > 1 ? `${value[0]}***` : '***';
        return [
          id,
          {
            ...(typeof name === 'string' &&
              name.trim() && { ownerName: name.trim() }),
            ...(match && { ownerEmail: `${mask(match[1])}@${mask(match[2])}` }),
          },
        ];
      }),
    );
  }

  private async findOwnerNames(ownerIds: readonly string[]) {
    if (!ownerIds.length) return new Map<string, string>();
    const users = await this.db()
      .collection<{ id: string; name?: string }>('users')
      .find(
        { id: { $in: [...new Set(ownerIds)] } },
        {
          ...majorityRead,
          projection: { _id: 0, id: 1, name: 1 },
        },
      )
      .toArray();
    return new Map(
      users.flatMap(({ id, name }) =>
        typeof name === 'string' && name.trim()
          ? [[id, name.trim()] as const]
          : [],
      ),
    );
  }

  async visibleOwnerNames(
    animals: { id: string; ownerId?: string }[],
    actor?: string,
  ) {
    if (!actor) return new Map<string, string>();
    const foreign = animals.filter(
      ({ ownerId }) => ownerId && ownerId !== actor,
    );
    const closed = foreign.length
      ? await this.db()
          .collection<AnimalOwnershipPeriodEntity>('animal_ownership_periods')
          .find(
            {
              animalId: { $in: foreign.map(({ id }) => id) },
              ownerId: actor,
              status: AnimalOwnershipPeriodStatus.Closed,
            },
            { ...majorityRead, projection: { _id: 0, animalId: 1 } },
          )
          .toArray()
      : [];
    const blocked = new Set(closed.map(({ animalId }) => animalId));
    const names = await this.findOwnerNames(
      animals.map(({ ownerId }) => ownerId).filter((id): id is string => !!id),
    );
    return new Map(
      animals.flatMap(({ id, ownerId }) => {
        const name = ownerId && names.get(ownerId);
        return name && !blocked.has(id) ? [[id, name] as const] : [];
      }),
    );
  }

  findAnimalsByCodePrefix(
    prefix: string,
    excludeAnimalId: string,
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
      .toArray();
  }

  async saveLink(
    link: RegisteredGenealogyLink,
    family?: Parameters<RegisteredGenealogyStore['saveLink']>[1],
    siblingNotice?: Parameters<RegisteredGenealogyStore['saveLink']>[2],
  ): ReturnType<RegisteredGenealogyStore['saveLink']> {
    try {
      return await this.connection.transaction(async (session) => {
        await this.lockTopology(session, this.connection);
        if (family && !(await this.hasLink(family.partnerLinkId, session)))
          throw new ConflictError(
            'The parents must be a confirmed genealogy pair',
          );
        await this.assertSameSpecies(
          [
            link.leftId,
            link.rightId,
            ...(family ? [family.secondParentLink.leftId] : []),
          ],
          session,
        );
        const primary = await this.saveLinkWithTopologyLock(link, session);
        if (primary.created && link.kind === 'SIBLING' && siblingNotice) {
          const notice = directSiblingNotice(
            siblingNotice.actorId,
            siblingNotice.animalId,
            siblingNotice.relativeAnimalId,
            link._id,
            link.createdAt,
            siblingNotice.sourceName,
            siblingNotice.targetName,
          );
          await this.db()
            .collection<NotificationRecord>('notifications')
            .insertOne(notice, { session });
          await this.db()
            .collection<PushOutbox>('notification_outbox')
            .insertOne(
              genealogyOutbox(notice, GENEALOGY_ADDITION_PUSH_PROTOCOL),
              { session },
            );
        }
        if (!family) return primary;
        const secondary = await this.saveLinkWithTopologyLock(
          family.secondParentLink,
          session,
        );
        return {
          link: primary.link,
          created: primary.created || secondary.created,
        };
      }, transactionOptions);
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

  async removeLink(
    animalId: string,
    relativeId: string,
    relationship: RegisteredRelationship,
  ) {
    const { leftId, rightId, kind } = registeredLinkIdentity(
      animalId,
      relativeId,
      relationship,
    );
    const _id = registeredLinkId(leftId, rightId, kind);
    try {
      await this.connection.transaction(async (session) => {
        await this.lockTopology(session, this.connection);
        const links = this.db().collection<RegisteredGenealogyLink>(
          registeredLinks.name,
        );
        const existing = await links.findOne(
          { _id },
          { ...readOptions, session },
        );
        if (
          (relationship === 'MOTHER' || relationship === 'FATHER') &&
          existing?.parentRole !== relationship
        )
          return;
        if (existing || kind === 'PARTNER')
          await this.fenceRelatedAnimal(relativeId, session);
        if (kind === 'PARTNER')
          await this.endPartnership(leftId, rightId, session);
        if (kind === 'PARENT' && existing)
          await this.detachBranchParent(leftId, rightId, session);
        if (existing) await links.deleteOne({ _id }, { session });
      }, transactionOptions);
    } catch (error) {
      if (
        error instanceof ConflictError ||
        error instanceof ServiceUnavailableException
      )
        throw error;
      throw new ServiceUnavailableException(
        'The genealogy unlink outcome could not be confirmed; retry the same request',
      );
    }
  }

  async deleteFamilyLinks(linkIds: string[], session: ClientSession) {
    await this.lockTopology(session, this.connection);
    if (linkIds.length)
      await this.db()
        .collection<RegisteredGenealogyLink>(registeredLinks.name)
        .deleteMany({ _id: { $in: linkIds } }, { session });
  }

  private async fenceRelatedAnimal(animalId: string, session: ClientSession) {
    const controls = this.db().collection<AnimalOwnershipControlEntity>(
      'animal_ownership_controls',
    );
    const result = await controls.updateOne(
      { animalId, transferLock: { $exists: false } },
      { $inc: { genealogyRequestRevision: 1 } },
      { session },
    );
    if (
      !result.matchedCount &&
      (await controls.findOne(
        { animalId, transferLock: { $exists: true } },
        { ...readOptions, session, projection: { _id: 1 } },
      ))
    )
      throw new ConflictError('The related animal is reserved by a transfer');
  }

  private async endPartnership(
    leftId: string,
    rightId: string,
    session: ClientSession,
  ) {
    const branches = this.db().collection<BranchRow>(FAMILY_BRANCH_COLLECTION);
    const pair = confirmedBranchPair(leftId, rightId);
    const options = { ...readOptions, session };
    const affected = await branches.find(pair, options).toArray();
    for (const row of affected) {
      const { children } = openPartnerSlot({
        ...row,
        children: row.children ?? [],
      });
      const result = await branches.updateOne(
        { _id: row._id, revision: row.revision },
        {
          $set: { partner: null, ...(children.length && { children }) },
          $unset: {
            confirmedPartnerRequestId: '',
            partnershipEnded: '',
            partnerEpoch: '',
            partnerConfirmedAt: '',
          },
          $inc: { revision: 1 },
        },
        options,
      );
      if (result.modifiedCount !== 1)
        throw new ConflictError(
          'The family branch changed while ending the partnership',
        );
    }
  }

  private async detachBranchParent(
    parentId: string,
    childId: string,
    session: ClientSession,
  ) {
    const branches = this.db().collection<BranchRow>(FAMILY_BRANCH_COLLECTION);
    const branch = await branches.findOne(
      {
        'children.id': childId,
        $or: [
          { 'root.id': parentId },
          { 'partner.id': parentId },
          { 'children.parentIds': parentId },
        ],
      },
      { ...readOptions, session },
    );
    if (!branch) return;
    if (branch.pendingPartner)
      throw new ConflictError(
        'The family branch is awaiting the proposed parent’s decision',
      );
    const children = (branch.children ?? []).flatMap((child) => {
      if (child.id !== childId) return [child];
      const remaining = familyChildParentIds(
        { ...branch, children: branch.children ?? [] },
        child,
      ).filter((id) => id !== parentId);
      return remaining.length ? [{ ...child, parentIds: remaining }] : [];
    });
    const reopen = branch.partnershipEnded && !children.length;
    await branches.updateOne(
      { _id: branch._id, revision: branch.revision },
      {
        ...(children.length
          ? { $set: { children } }
          : {
              $unset: {
                children: '',
                ...(reopen && {
                  partnershipEnded: '',
                  confirmedPartnerRequestId: '',
                }),
              },
              ...(reopen && { $set: { partner: null } }),
            }),
        $inc: { revision: 1 },
      },
      { session },
    );
  }

  hasConfirmedPartnerPair(
    animalId: string,
    partnerId: string,
    session?: ClientSession,
  ): Promise<boolean> {
    const [leftId, rightId] = [animalId, partnerId].sort();
    return this.hasLink(registeredLinkId(leftId, rightId, 'PARTNER'), session);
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
      .findOne(confirmedBranchPair(animalId, relativeId), options);
    if (branch) return true;
    const [animalParents, relativeParents] = await Promise.all([
      this.readBranchParents(animalId),
      this.readBranchParents(relativeId),
    ]);
    return (
      animalParents.some(({ id, manual }) => id === relativeId && !manual) ||
      relativeParents.some(({ id, manual }) => id === animalId && !manual)
    );
  }

  async connectedSiblingParents(animalId: string, relativeId: string) {
    const parentsOf = async (id: string) => {
      const [links, branchParents] = await Promise.all([
        this.confirmedParentIds(id),
        this.readBranchParents(id),
      ]);
      return [
        ...new Map(
          [...links.map((id) => ({ id, manual: false })), ...branchParents].map(
            (parent) => [parent.id, parent],
          ),
        ).values(),
      ];
    };
    const [left, right] = await Promise.all([
      parentsOf(animalId),
      parentsOf(relativeId),
    ]);
    return left.filter((parent) => right.some(({ id }) => parent.id === id));
  }

  private async readBranchParents(animalId: string) {
    const row = await this.db()
      .collection<BranchRow>(FAMILY_BRANCH_COLLECTION)
      .findOne({ 'children.id': animalId }, majorityRead);
    const children = row?.children ?? [];
    const child = children.find(
      ({ id, type }) => id === animalId && type === 'REGISTERED',
    );
    if (!row || !child) return [];
    const { root, partner } = row;
    return familyChildParentIds({ ...row, children }, child).map((id) => ({
      id,
      manual: [root, partner].some(
        (member) => member?.id === id && member.type === 'MANUAL',
      ),
    }));
  }

  async hasLink(id: string, session?: ClientSession, createdThrough?: string) {
    const existing = await this.db()
      .collection<RegisteredGenealogyLink>(registeredLinks.name)
      .findOne(
        {
          _id: id,
          ...(createdThrough && { createdAt: { $lte: createdThrough } }),
        },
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
    await this.assertSameSpecies([link.leftId, link.rightId], session);
    return this.saveLinkWithTopologyLock(link, session);
  }

  async saveFamilyLinksInTransaction(
    links: RegisteredGenealogyLink[],
    allowedParents: string[],
    session: ClientSession,
    connection: Connection,
  ) {
    await this.lockTopology(session, connection);
    await this.assertSameSpecies(
      [
        ...allowedParents,
        ...links.flatMap(({ leftId, rightId }) => [leftId, rightId]),
      ],
      session,
    );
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

  async assertSameSpecies(animalIds: string[], session: ClientSession) {
    const ids = [...new Set(animalIds)];
    if (ids.length < 2) return;
    const animals = await this.db()
      .collection<Pick<GenealogyAnimal, 'id' | 'species'>>('animals')
      .find(
        { id: { $in: ids } },
        { ...readOptions, session, projection: { _id: 0, id: 1, species: 1 } },
      )
      .toArray();
    if (animals.length !== ids.length)
      throw new ConflictError('GENEALOGY_SPECIES_UNKNOWN');
    assertSameGenealogySpecies(animals);
  }

  async confirmedParentIds(childId: string, session?: ClientSession) {
    const parents = await this.confirmedParentLinks(childId, session);
    return parents.map(({ leftId }) => leftId);
  }

  confirmedParentLinks(
    childId: string,
    session?: ClientSession,
  ): Promise<Pick<RegisteredGenealogyLink, '_id' | 'leftId' | 'createdAt'>[]> {
    return this.db()
      .collection<RegisteredGenealogyLink>(registeredLinks.name)
      .find(
        { kind: 'PARENT', rightId: childId },
        {
          ...(session ? { ...readOptions, session } : majorityRead),
          projection: { leftId: 1, createdAt: 1 },
        },
      )
      .sort({ _id: 1 })
      .limit(3)
      .toArray();
  }

  async lockTopology(session: ClientSession, connection: Connection) {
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
      const branches = this.db().collection<BranchRow>(
        FAMILY_BRANCH_COLLECTION,
      );
      const branch = await branches.findOne(
        { 'children.id': link.rightId },
        {
          ...readOptions,
          session,
          projection: { root: 1, partner: 1, children: 1 },
        },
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
      const child = branch?.children?.find(({ id }) => id === link.rightId);
      const confirmed = new Set([
        ...(await this.confirmedParentIds(link.rightId, session)),
        ...(child?.parentIds ?? []),
        link.leftId,
      ]);
      if (confirmed.size > 2)
        throw new ConflictError(
          'A child can have at most two confirmed parents',
        );
      if (
        branch &&
        child?.parentIds &&
        !child.parentIds.includes(link.leftId)
      ) {
        await branches.updateOne(
          { _id: branch._id, 'children.id': child.id },
          {
            $addToSet: { 'children.$.parentIds': link.leftId },
            $inc: { revision: 1 },
          },
          { session },
        );
      }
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

  async listLinks(
    animalId: string,
    limit: number,
    after?: string,
    actor?: string,
  ) {
    return this.readLinks(animalId, limit, after, undefined, actor);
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
    actor?: string,
  ) {
    const db = this.db();
    const options = session ? { ...readOptions, session } : majorityRead;
    const stored = await db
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
    const page = new Map<string, ReadableLink>(
      stored.map((link) => [link._id, link]),
    );
    const storedIds = new Set(page.keys());
    // A confirmed pair can live in several branches or also have an individual
    // link. Merge by the canonical pair ID before applying the shared cursor.
    const pairs = db.collection<BranchRow>(FAMILY_BRANCH_COLLECTION).find(
      {
        'root.type': 'REGISTERED',
        'partner.type': 'REGISTERED',
        partnershipEnded: { $ne: true },
        $or: [{ 'root.id': animalId }, { 'partner.id': animalId }],
      },
      {
        ...options,
        projection: { root: 1, partner: 1, partnerConfirmedAt: 1 },
      },
    );
    for await (const { root, partner, partnerConfirmedAt } of pairs) {
      if (!partner || root.id === partner.id) continue;
      const [leftId, rightId] = [root.id, partner.id].sort();
      const id = registeredLinkId(leftId, rightId, 'PARTNER');
      if ((after && id <= after) || storedIds.has(id)) continue;
      const previousDate = page.get(id)?.createdAt;
      if (
        !previousDate ||
        (partnerConfirmedAt && partnerConfirmedAt < previousDate)
      )
        page.set(id, {
          _id: id,
          leftId,
          rightId,
          kind: 'PARTNER',
          ...(partnerConfirmedAt && { createdAt: partnerConfirmedAt }),
        });
      if (page.size > limit) page.delete([...page.keys()].sort().at(-1)!);
    }
    const links = [...page.keys()].sort().map((id) => page.get(id)!);
    if (!links.length) return [];
    const ids = links.map((link) =>
      link.leftId === animalId ? link.rightId : link.leftId,
    );
    const animals = await db
      .collection<GenealogyAnimal>('animals')
      .find(
        { id: { $in: ids } },
        {
          ...options,
          projection: {
            ...summaryProjection,
            ...(!session && { ownerId: 1, sex: 1 }),
          },
        },
      )
      .toArray();
    const names = await this.visibleOwnerNames(animals, actor);
    const byId = new Map(
      animals.map((animal) => [
        animal.id,
        genealogyAnimalSummary({
          ...animal,
          ...animalLifeStatus(animal),
          ownerName: names.get(animal.id),
          sex: session ? undefined : (animal.sex ?? null),
        }),
      ]),
    );
    return links.map((link, index) =>
      registeredLinkView(animalId, link, byId.get(ids[index])),
    );
  }

  async findConnectedAnimalSummaries(
    ids: readonly string[],
    actor: string,
  ): Promise<ConnectedGenealogyAnimal[]> {
    const db = this.db();
    const animals = await db
      .collection<GenealogyAnimal>('animals')
      .find(
        { id: { $in: ids } },
        {
          ...majorityRead,
          projection: {
            ...summaryProjection,
            ownerId: 1,
            sex: 1,
            ...approximateAgeProjection,
          },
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
    const names = await this.findOwnerNames(
      animals.map(({ ownerId }) => ownerId).filter(Boolean),
    );
    return animals.map((animal) => {
      const approximateAge = genealogyApproximateAge(animal);
      const summary = genealogyAnimalSummary({
        ...animal,
        ...animalLifeStatus(animal),
        ownerName: names.get(animal.ownerId),
        sex: animal.sex ?? null,
      });
      return approximateAge
        ? { ...summary, ...approximateAge, birthDate: null }
        : summary;
    });
  }

  private db() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException(
        'Registered genealogy storage is unavailable',
      );
    return this.connection.db;
  }
}
