import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { mongo, type ClientSession, type Connection } from 'mongoose';
import { animalLifeStatus } from '../../animal/domain/animal-life-status';
import type { ArchiveDefinition } from '../../animal-transfer/domain/ownership-archive';
import {
  manualBirthView,
  type ManualRelativeRecord,
} from '../domain/manual-relative';
import {
  genealogySex,
  type RegisteredGenealogyLink,
} from '../domain/registered-genealogy';
import type { FlowCollection } from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { DomainError } from '../../shared/domain/DomainError';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import {
  FAMILY_BRANCH_COLLECTION,
  familyChildParentIds,
  openPartnerSlot,
  type FamilyBranch,
  type FamilyBranchChange,
  type FamilyBranchStore,
  type FamilyMember,
  type PendingFamilyPartner,
} from '../domain/family-branch';
import { MongoManualRelatives } from './mongo-manual-relatives';
import type {
  FamilyRemovalCommand,
  planFamilyRemoval,
} from '../domain/family-removal';
import {
  animalLifeProjection,
  MongoRegisteredGenealogy,
} from './mongo-registered-genealogy';

const branches: FlowCollection = {
  name: FAMILY_BRANCH_COLLECTION,
  management: 'OWNED',
  indexes: [
    { id: 'GENEALOGY_BRANCH_ROOT', key: { 'root.id': 1, _id: 1 } },
    { id: 'GENEALOGY_BRANCH_PARTNER', key: { 'partner.id': 1, _id: 1 } },
    {
      id: 'GENEALOGY_BRANCH_PENDING_CANDIDATE',
      key: { 'pendingPartner.candidate.id': 1, _id: 1 },
    },
    { id: 'GENEALOGY_BRANCH_PARENT', key: { 'children.parentIds': 1, _id: 1 } },
    {
      id: 'GENEALOGY_BRANCH_CHILD',
      key: { 'children.id': 1 },
      unique: true,
      sparse: true,
    },
  ],
};
const operations: FlowCollection = {
  name: 'animal_genealogy_family_operations',
  management: 'OWNED',
  indexes: [],
};
const historyName = 'animal_genealogy_history';
const readOptions = {
  collation: { locale: 'simple' },
  maxTimeMS: 5000,
} as const;
const majority = {
  ...readOptions,
  readPreference: 'primary',
  readConcern: { level: 'majority' },
} as const;
const transactionOptions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
} as const;
const archiveRowId = (periodId: string, branchId: string) =>
  [periodId, 'family', branchId].join(':');
type BranchRow = { _id: string; children?: FamilyBranch['children'] } & Omit<
  FamilyBranch,
  'children'
>;
type Receipt = {
  _id: string;
  rootId: string;
  fingerprint: string;
  branch: FamilyBranch;
};
type ArchivedFamily = {
  _id: string;
  periodId: string;
  kind: 'FAMILY_BRANCH';
  branch: FamilyBranch;
};

function view(row: BranchRow, includePending = true): FamilyBranch {
  const {
    id,
    root,
    partner,
    children = [],
    revision,
    pendingPartner,
    confirmedPartnerRequestId,
    partnershipEnded,
    partnerEpoch,
    partnerConfirmedAt,
  } = row;
  const branch: FamilyBranch = {
    id,
    root,
    partner,
    children,
    revision,
    ...(partnershipEnded && { partnershipEnded }),
    ...(includePending && pendingPartner && { pendingPartner }),
    ...(includePending && partnerEpoch && { partnerEpoch }),
    ...(includePending && partnerConfirmedAt && { partnerConfirmedAt }),
    ...(includePending &&
      confirmedPartnerRequestId && { confirmedPartnerRequestId }),
  };
  return includePending && partnershipEnded ? openPartnerSlot(branch) : branch;
}

@Injectable()
export class MongoFamilyBranches implements FamilyBranchStore, OnModuleInit {
  private readonly logger = new Logger(MongoFamilyBranches.name);
  private prepared = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly registered: MongoRegisteredGenealogy,
    private readonly manual: MongoManualRelatives,
  ) {}

  async onModuleInit() {
    const collectionNames = [branches.name, operations.name];
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      collectionNames,
      this.logger,
      'genealogy-family',
      [branches, operations],
    );
  }

  async find(rootId: string, branchId: string): Promise<FamilyBranch | null> {
    const row = await this.rows().findOne(
      {
        _id: branchId,
        $or: [
          { 'root.id': rootId },
          {
            'partner.id': rootId,
            'partner.type': 'REGISTERED',
            partnershipEnded: { $ne: true },
          },
        ],
      },
      majority,
    );
    return row ? view(row) : null;
  }

  async findReadable(animalId: string, branchId: string) {
    const row = await this.rows().findOne({ _id: branchId }, majority);
    if (!row) return null;
    const branch = view(row);
    if (branch.root.id === animalId) return branch;
    if (row.partner?.id === animalId && row.partner.type === 'MANUAL')
      return null;
    if (branch.partner?.id === animalId && branch.partner.type === 'REGISTERED')
      return branch;
    return branch.children.some(
      (child) =>
        (child.type === 'REGISTERED' && child.id === animalId) ||
        child.parentIds?.includes(animalId),
    )
      ? branch
      : null;
  }

  async removeManualRelative(animalId: string, relativeId: string) {
    try {
      await this.connection.transaction(async (session) => {
        await this.manual.lockTree(animalId, session);
        const relative = await this.manual.find(animalId, relativeId, session);
        if (!relative) return;

        const row = await this.rows().findOne(
          {
            $or: [
              { 'root.id': relativeId, 'children.0': { $exists: true } },
              { 'partner.id': relativeId },
              { 'children.id': relativeId },
            ],
          },
          { ...readOptions, session },
        );
        if (row) {
          const branch = view(row);
          if (branch.root.id === relativeId)
            throw new ConflictError(
              'The manual parent still has children in this branch',
            );
          const isPartner = branch.partner?.id === relativeId;
          const member = isPartner
            ? branch.partner
            : branch.children.find(({ id }) => id === relativeId);
          if (
            member?.type !== 'MANUAL' ||
            (member.treeAnimalId ?? branch.root.id) !== animalId
          )
            throw new ConflictError(
              'The manual relative does not belong to this branch tree',
            );
          if (branch.pendingPartner)
            throw new ConflictError(
              'The family branch is awaiting the proposed parent’s decision',
            );

          const children = isPartner
            ? branch.children.map((child) => ({
                ...child,
                parentIds: familyChildParentIds(branch, child).filter(
                  (id) => id !== relativeId,
                ),
              }))
            : branch.children.filter(({ id }) => id !== relativeId);
          const { partnershipEnded, ...otherFields } = branch;
          const reopen = partnershipEnded && !children.length;
          await this.writeBranch(
            branch,
            {
              ...(isPartner ? openPartnerSlot(otherFields) : otherFields),
              ...(partnershipEnded && !reopen && { partnershipEnded }),
              partner: isPartner || reopen ? null : branch.partner,
              children,
              revision: branch.revision + 1,
            },
            session,
          );
        }
        await this.manual.retire(relative, session);
      }, transactionOptions);
    } catch (error) {
      if (
        error instanceof DomainError ||
        error instanceof ServiceUnavailableException
      )
        throw error;
      throw new ServiceUnavailableException(
        'The manual relative removal could not be confirmed; retry the same request',
      );
    }
  }

  async findInTransaction(
    branchId: string,
    session?: ClientSession,
  ): Promise<FamilyBranch | null> {
    const row = await this.rows().findOne(
      { _id: branchId },
      session ? { ...readOptions, session } : majority,
    );
    return row ? view(row) : null;
  }

  async findByRegisteredChild(
    rootId: string | undefined,
    childId: string,
    session?: ClientSession,
  ) {
    const row = await this.rows().findOne(
      { 'children.id': childId, ...(rootId && { 'root.id': rootId }) },
      session ? { ...readOptions, session } : majority,
    );
    return row?.children?.some(
      ({ id, type }) => id === childId && type === 'REGISTERED',
    )
      ? view(row)
      : null;
  }

  async hasRootManualChild(
    rootId: string,
    childId: string,
    session: ClientSession,
  ) {
    const child = await this.manual.find(rootId, childId, session);
    return child?.anchorId === rootId && child.relationship === 'CHILD';
  }

  async appendApprovedChild(
    previous: FamilyBranch | null,
    branch: FamilyBranch,
    manual: ManualRelativeRecord | undefined,
    links: RegisteredGenealogyLink[],
    session: ClientSession,
  ): Promise<void> {
    await this.writeBranch(previous, branch, session);
    if (manual) await this.manual.addFamilyRelative(manual, session);
    await this.writeRegisteredLinks(branch, links, session);
    await this.assertManualParentCapacity(branch, previous, session);
  }

  async fenceChildProposal(branch: FamilyBranch, session: ClientSession) {
    const result = await this.rows().updateOne(
      { _id: branch.id, revision: branch.revision },
      { $inc: { revision: 1 } },
      { session },
    );
    if (result.modifiedCount !== 1)
      throw new ConflictError(
        'The family branch changed while opening the proposal',
      );
  }

  async reservePartner(
    branch: FamilyBranch,
    pending: PendingFamilyPartner,
    session: ClientSession,
  ) {
    if (branch.partner || branch.pendingPartner)
      throw new ConflictError('The partner slot is already filled or pending');
    await this.writeBranch(
      branch,
      {
        ...branch,
        pendingPartner: pending,
        revision: branch.revision + 1,
      },
      session,
    );
  }

  async releasePartner(
    branchId: string,
    requestId: string,
    session: ClientSession,
  ) {
    await this.rows().updateOne(
      { _id: branchId, 'pendingPartner.requestId': requestId },
      { $unset: { pendingPartner: '' }, $inc: { revision: 1 } },
      { session },
    );
  }

  async updatePartnerProcess(
    branchId: string,
    process: NonNullable<PendingFamilyPartner['process']>,
    session: ClientSession,
  ) {
    const updated = await this.rows().updateOne(
      { _id: branchId, 'pendingPartner.requestId': process.id },
      { $set: { 'pendingPartner.process': process }, $inc: { revision: 1 } },
      { session },
    );
    if (updated.modifiedCount !== 1)
      throw new ConflictError('The pending family process changed');
  }

  async confirmPartner(
    previous: FamilyBranch,
    branch: FamilyBranch,
    links: RegisteredGenealogyLink[],
    session: ClientSession,
    manual?: ManualRelativeRecord,
  ) {
    await this.writeBranch(previous, branch, session);
    if (manual) {
      await this.manual.addFamilyRelative(manual, session);
      for (const child of branch.children) {
        if (
          child.type === 'MANUAL' &&
          child.treeAnimalId &&
          child.treeAnimalId !== branch.root.id &&
          child.parentIds?.includes(manual._id)
        )
          await this.setManualChildParents(
            child.id,
            child.treeAnimalId,
            child.parentIds,
            session,
          );
      }
    }
    await this.linkManualChildren(branch, session);
    await this.writeRegisteredLinks(branch, links, session);
  }

  async confirmReplacementChild(
    previous: FamilyBranch,
    branch: FamilyBranch,
    child: FamilyMember,
    links: RegisteredGenealogyLink[],
    session: ClientSession,
  ) {
    await this.writeBranch(previous, branch, session);
    if (
      child.type === 'MANUAL' &&
      (!child.treeAnimalId || child.treeAnimalId === branch.root.id)
    ) {
      await this.manual.linkFamilyChildren(
        child.treeAnimalId ?? branch.root.id,
        [child.id],
        branch.partner!.id,
        session,
      );
    }
    await this.writeRegisteredLinks(branch, links, session);
    await this.assertManualParentCapacity(branch, previous, session);
  }

  async list(
    animalId: string,
    count: number,
    after?: string,
    actor?: string,
  ): Promise<FamilyBranch[]> {
    const at = new Date().toISOString();
    const rows = await this.listRows(animalId, count, after, undefined, at);
    return this.withMemberDetails(
      rows.map((row) => {
        const branch = view(row);
        if (branch.pendingPartner && branch.pendingPartner.expiresAt <= at)
          delete branch.pendingPartner;
        if (
          branch.pendingPartner?.candidate.id === animalId &&
          branch.pendingPartner.process
        ) {
          const eligibleIds = new Set(
            branch.pendingPartner.process.children.map(
              ({ childId }) => childId,
            ),
          );
          branch.children = branch.children.filter(({ id }) =>
            eligibleIds.has(id),
          );
        }
        return branch;
      }),
      undefined,
      actor,
    );
  }

  private async withMemberDetails(
    items: FamilyBranch[],
    session?: ClientSession,
    actor?: string,
  ) {
    const ids = new Set<string>();
    const manualIds = new Set<string>();
    for (const { root, partner, children, pendingPartner } of items) {
      for (const member of [
        root,
        partner,
        ...children,
        pendingPartner?.candidate,
      ]) {
        if (member?.type === 'REGISTERED') ids.add(member.id);
        if (member?.type === 'MANUAL') manualIds.add(member.id);
      }
    }
    if (!ids.size && !manualIds.size) return items;
    const [animals, relatives] = await Promise.all([
      this.db()
        .collection<
          {
            id: string;
            birthDate?: string;
            ownerId?: string;
            sex?: string | null;
          } & Parameters<typeof animalLifeStatus>[0]
        >('animals')
        .find(
          { id: { $in: [...ids] } },
          {
            ...(session ? { ...readOptions, session } : majority),
            projection: {
              _id: 0,
              id: 1,
              birthDate: 1,
              ...(actor && { ownerId: 1 }),
              ...(!session && { sex: 1 }),
              ...animalLifeProjection,
            },
          },
        )
        .toArray(),
      manualIds.size ? this.manual.findSummaries([...manualIds], session) : [],
    ]);
    const byId = new Map(animals.map((animal) => [animal.id, animal]));
    const names = actor
      ? await this.registered.visibleOwnerNames(animals, actor)
      : new Map<string, string>();
    const manuals = new Map(
      relatives.map((relative) => [relative._id, relative]),
    );
    function withDetails(
      member: FamilyMember,
      rootId: string,
      includeOwner = true,
    ): FamilyMember {
      if (member.type === 'MANUAL') {
        const relative = manuals.get(member.id);
        if (relative?.animalId !== (member.treeAnimalId ?? rootId))
          return session
            ? member
            : { ...member, sex: genealogySex(member.sex) };
        const result = {
          ...member,
          name: relative.name,
          ...(!session && { sex: genealogySex(relative.sex) }),
        };
        delete result.birthDate;
        delete result.unknownBirthDate;
        delete result.approximateAgeMinMonths;
        delete result.approximateAgeMaxMonths;
        return { ...result, ...manualBirthView(relative) };
      }
      const animal = byId.get(member.id);
      if (!animal)
        return session ? member : { ...member, sex: genealogySex(member.sex) };
      const ownerName = includeOwner ? names.get(member.id) : undefined;
      const result = {
        ...member,
        ...animalLifeStatus(animal),
        ...(ownerName && { ownerName }),
        ...(!session && { sex: genealogySex(animal.sex) }),
      };
      if (animal.birthDate) result.birthDate = animal.birthDate;
      else delete result.birthDate;
      return result;
    }
    return items.map(
      ({ root, partner, children, pendingPartner, ...branch }) => ({
        ...branch,
        root: withDetails(root, root.id),
        partner: partner && withDetails(partner, root.id),
        children: children.map((child) => withDetails(child, root.id)),
        ...(pendingPartner && {
          pendingPartner: {
            ...pendingPartner,
            candidate: withDetails(pendingPartner.candidate, root.id, false),
          },
        }),
      }),
    );
  }

  async listArchived(
    periodId: string,
    count: number,
    after?: string,
  ): Promise<FamilyBranch[]> {
    const rows = await this.history()
      .find(
        {
          periodId,
          kind: 'FAMILY_BRANCH',
          ...(after && { _id: { $gt: archiveRowId(periodId, after) } }),
        },
        majority,
      )
      .sort({ _id: 1 })
      .limit(count)
      .toArray();
    return rows.map(({ branch }) => branch);
  }

  async replay(
    rootId: string,
    operationId: string,
    fingerprint: string,
    session?: ClientSession,
  ): Promise<FamilyBranch | null> {
    const receipt = await this.receipts().findOne(
      { _id: operationId, rootId },
      session ? { ...readOptions, session } : majority,
    );
    if (!receipt) return null;
    if (receipt.fingerprint !== fingerprint)
      throw new ConflictError(
        'Idempotency-Key is already used for another family operation',
      );
    return receipt.branch;
  }

  async saveRemoval(
    previous: FamilyBranch,
    plan: ReturnType<typeof planFamilyRemoval>,
    command: FamilyRemovalCommand,
    session: ClientSession,
  ) {
    const partner = previous.partner;
    const preservedPair =
      plan.pairLinkId &&
      partner &&
      (await this.rows().findOne(
        {
          _id: { $ne: previous.id },
          'root.type': 'REGISTERED',
          'partner.type': 'REGISTERED',
          partnershipEnded: { $ne: true },
          $or: [
            { 'root.id': previous.root.id, 'partner.id': partner.id },
            { 'root.id': partner.id, 'partner.id': previous.root.id },
          ],
        },
        { ...readOptions, session, projection: { _id: 1 } },
      ));
    await this.registered.deleteFamilyLinks(
      preservedPair
        ? plan.linkIds.filter((id) => id !== plan.pairLinkId)
        : plan.linkIds,
      session,
    );
    await this.writeBranch(previous, plan.branch, session);
    if (plan.detachedManualPartner) {
      const { id, treeAnimalId } = plan.detachedManualPartner;
      await this.manual.detachFamilyPartner(
        treeAnimalId ?? previous.root.id,
        id,
        session,
      );
    }
    for (const { child, parentIds } of plan.changedManualChildren) {
      await this.setManualChildParents(
        child.id,
        child.treeAnimalId ?? previous.root.id,
        parentIds,
        session,
      );
    }
    for (const member of plan.retired) {
      const relative = await this.manual.find(
        member.treeAnimalId ?? previous.root.id,
        member.id,
        session,
      );
      if (relative) await this.manual.retire(relative, session);
    }
    await this.receipts().insertOne(
      {
        _id: command.operationId,
        rootId: command.animalId,
        fingerprint: command.fingerprint,
        branch: plan.branch,
      },
      { session },
    );
  }

  async setManualChildParents(
    childId: string,
    treeAnimalId: string,
    parentIds: string[],
    session: ClientSession,
  ) {
    const relative = await this.manual.find(treeAnimalId, childId, session);
    if (!relative)
      throw new ConflictError('A manual child in the family branch is missing');
    await this.manual.setFamilyParents(relative, parentIds, session);
  }

  async apply(
    change: FamilyBranchChange,
    hooks?: {
      beforeWrite?: (session: ClientSession) => Promise<void>;
      afterWrite?: (session: ClientSession) => Promise<void>;
    },
  ): Promise<{ branch: FamilyBranch; created: boolean }> {
    const {
      branch,
      previous,
      operationId,
      operationAnimalId,
      fingerprint,
      manual,
      registeredLinks,
    } = change;
    const rootId = operationAnimalId ?? branch.root.id;
    try {
      return await this.connection.transaction(async (session) => {
        const replayed = await this.replay(
          rootId,
          operationId,
          fingerprint,
          session,
        );
        if (replayed) return { branch: replayed, created: false };
        await hooks?.beforeWrite?.(session);
        await this.writeBranch(previous, branch, session);
        if (manual) await this.manual.addFamilyRelative(manual, session);
        await this.linkManualChildren(branch, session);
        await this.writeRegisteredLinks(branch, registeredLinks, session);
        await this.assertManualParentCapacity(branch, previous, session);
        await hooks?.afterWrite?.(session);
        const saved = hooks?.afterWrite
          ? await this.findInTransaction(branch.id, session)
          : branch;
        if (!saved)
          throw new ConflictError(
            'The family branch changed before publishing',
          );
        await this.recordOperation(
          operationId,
          rootId,
          fingerprint,
          saved,
          session,
        );
        return { branch: saved, created: true };
      }, transactionOptions);
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        const replayed = await this.replay(rootId, operationId, fingerprint);
        if (replayed) return { branch: replayed, created: false };
        throw new ConflictError(
          'The child is already assigned to a family branch',
        );
      }
      if (
        error instanceof DomainError ||
        error instanceof ServiceUnavailableException
      )
        throw error;
      throw new ServiceUnavailableException(
        'The family branch outcome could not be confirmed; retry with the same Idempotency-Key',
      );
    }
  }

  async recordOperation(
    operationId: string,
    rootId: string,
    fingerprint: string,
    branch: FamilyBranch,
    session: ClientSession,
  ) {
    await this.receipts().insertOne(
      { _id: operationId, rootId, fingerprint, branch },
      { session },
    );
  }

  private async linkManualChildren(
    branch: FamilyBranch,
    session: ClientSession,
  ) {
    const partnerId = branch.partner?.id;
    if (!partnerId) return;
    const rootId = branch.root.id;
    await this.manual.linkFamilyChildren(
      rootId,
      branch.children
        .filter(
          (child) =>
            child.type === 'MANUAL' &&
            (!child.treeAnimalId || child.treeAnimalId === rootId) &&
            (!child.parentIds || child.parentIds.includes(partnerId)),
        )
        .map((child) => child.id),
      partnerId,
      session,
    );
  }

  private async writeBranch(
    previous: FamilyBranch | null,
    branch: FamilyBranch,
    session: ClientSession,
  ) {
    // Empty branches have no entry in the sparse index for children.
    const { children, ...fields } = branch;
    const row = { ...fields, ...(children.length > 0 && { children }) };
    if (!previous) {
      await this.rows().insertOne({ _id: branch.id, ...row }, { session });
      return;
    }
    const result = await this.rows().replaceOne(
      {
        _id: branch.id,
        'root.id': previous.root.id,
        revision: previous.revision,
      },
      row,
      { session },
    );
    if (result.modifiedCount !== 1)
      throw new ConflictError(
        'The family branch has changed; reload it before continuing',
      );
  }

  private async writeRegisteredLinks(
    branch: FamilyBranch,
    links: RegisteredGenealogyLink[],
    session: ClientSession,
  ) {
    if (!links.length && branch.partner?.type !== 'REGISTERED') return;
    const parents = branch.root.type === 'REGISTERED' ? [branch.root.id] : [];
    if (branch.partner?.type === 'REGISTERED') parents.push(branch.partner.id);
    await this.registered.saveFamilyLinksInTransaction(
      links,
      parents,
      session,
      this.connection,
    );
  }

  private async assertManualParentCapacity(
    branch: FamilyBranch,
    previous: FamilyBranch | null,
    session: ClientSession,
  ) {
    const partner = branch.partner;
    if (partner?.type !== 'MANUAL') return;
    const children = branch.children.filter((child) => {
      if (
        child.type !== 'REGISTERED' ||
        !familyChildParentIds(branch, child).includes(partner.id)
      )
        return false;
      const before = previous?.children.find(({ id }) => id === child.id);
      return (
        !before || !familyChildParentIds(previous!, before).includes(partner.id)
      );
    });
    if (!children.length) return;
    await this.registered.lockTopology(session, this.connection);
    if (branch.root.type === 'REGISTERED')
      await this.registered.assertSameSpecies(
        [branch.root.id, ...children.map(({ id }) => id)],
        session,
      );
    for (const child of children) {
      const parents = await this.registered.confirmedParentIds(
        child.id,
        session,
      );
      if (parents.some((id) => id !== branch.root.id))
        throw new ConflictError(
          'A child has a parent outside the selected family branch',
        );
    }
  }

  async captureForPeriod(
    archive: ArchiveDefinition,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw new ConflictError(
        'Family branches require the transfer ownership transaction',
      );
    let after: string | undefined;
    for (;;) {
      const page = await this.listRows(archive.animalId, 50, after, session);
      if (!page.length) return;
      const snapshots = await this.withMemberDetails(
        page.map((row) => view(row, false)),
        session,
      );
      await this.history().insertMany(
        snapshots.map((branch) => ({
          _id: archiveRowId(archive.periodId, branch.id),
          periodId: archive.periodId,
          kind: 'FAMILY_BRANCH' as const,
          branch,
        })),
        { session },
      );
      after = page[page.length - 1].id;
    }
  }

  private listRows(
    animalId: string,
    count: number,
    after?: string,
    session?: ClientSession,
    pendingAt?: string,
  ): Promise<BranchRow[]> {
    return this.rows()
      .find(
        {
          $or: [
            { 'root.id': animalId },
            { 'partner.id': animalId },
            { 'children.parentIds': animalId },
            { 'children.id': animalId },
            ...(pendingAt
              ? [
                  {
                    'pendingPartner.candidate.id': animalId,
                    'pendingPartner.process.status': 'PENDING' as const,
                    'pendingPartner.expiresAt': {
                      $gt: pendingAt,
                    },
                  },
                ]
              : []),
          ],
          ...(after && { _id: { $gt: after } }),
        },
        session ? { ...readOptions, session } : majority,
      )
      .sort({ _id: 1 })
      .limit(count)
      .toArray();
  }

  private rows() {
    return this.db().collection<BranchRow>(branches.name);
  }
  private receipts() {
    return this.db().collection<Receipt>(operations.name);
  }
  private history() {
    return this.db().collection<ArchivedFamily>(historyName);
  }

  private db() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException(
        'Family branch storage is unavailable',
      );
    return this.connection.db;
  }
}
