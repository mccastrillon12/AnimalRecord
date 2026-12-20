import {
  HttpException,
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { InjectConnection } from '@nestjs/mongoose';
import { animalLifeStatus } from '../../animal/domain/animal-life-status';
import { type ClientSession, type Connection, mongo } from 'mongoose';
import { v5 as uuidFromKey } from 'uuid';
import {
  FLOW_REQUIREMENTS,
  type FlowCollection,
} from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { DomainError } from '../../shared/domain/DomainError';
import { ForbiddenError } from '../../shared/domain/errors/ForbiddenError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  GENEALOGY_ADDITION_NOTICE,
  GENEALOGY_FINAL_DECISION_NOTICES,
  GENEALOGY_REMOVAL_NOTICE,
  type NotificationRecord,
} from '../../notification/domain/notification';
import {
  planFamilyRemoval,
  type FamilyRemovalCommand,
} from '../domain/family-removal';
import {
  GENEALOGY_DECISION_PUSH_PROTOCOL,
  type PushOutbox,
} from '../../notification/domain/notification-push';
import {
  genealogyPartialApprovalNotice,
  genealogyOutbox,
  genealogyResolutionNotices,
  receivedGenealogyNotice,
} from '../domain/genealogy-notices';
import {
  genealogyApprovals,
  genealogyApprovers,
  genealogyInitiator,
  genealogyExpiresAt,
  genealogyOutcome,
  genealogyParticipants,
  genealogyRequestState,
  replacementChildRequestId,
  type FamilyChildRequestInput,
  type FirstParentRequestInput,
  type FamilyParentRequests,
  type FamilyPartnerRequestInput,
  type GenealogyAction,
  type GenealogyDirection,
  type GenealogyOwnerStamp,
  type GenealogyRequest,
  type GenealogyRequestCommand,
  type GenealogyRequestCursor,
  type GenealogyRequestFilter,
  type GenealogyRequestInput,
  type GenealogyParticipant,
  type GenealogyRequestStore,
} from '../domain/genealogy-request';
import {
  assertSameGenealogySpecies,
  registeredLink,
  registeredLinkId,
  type GenealogyAnimal,
} from '../domain/registered-genealogy';
import { manualRelativeFields } from '../application/animal-genealogy';
import {
  manualBirthView,
  type ManualRelativeRecord,
} from '../domain/manual-relative';
import {
  familyChildParentIds,
  type FamilyBranch,
  type FamilyBranchChange,
  type FamilyMember,
  type FamilyParentProcess,
} from '../domain/family-branch';
import { MongoFamilyBranches } from './mongo-family-branches';
import {
  animalLifeProjection,
  MongoRegisteredGenealogy,
} from './mongo-registered-genealogy';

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
      id: 'GENEALOGY_REQUEST_CHILD_APPROVER',
      key: { 'familyChild.approvals.ownerId': 1, createdAt: -1, _id: -1 },
    },
    {
      id: 'GENEALOGY_REQUEST_PARTNER_APPROVER',
      key: { 'familyPartner.approvals.ownerId': 1, createdAt: -1, _id: -1 },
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
    {
      id: 'GENEALOGY_REQUEST_FAMILY_CHILD',
      key: { 'familyChild.registeredChild.animalId': 1, status: 1 },
    },
    {
      id: 'GENEALOGY_REQUEST_FAMILY_PARTNER_CHILD',
      key: { 'familyPartner.registeredChildren.animalId': 1, status: 1 },
    },
    {
      id: 'GENEALOGY_REQUEST_BRANCH_CHILD',
      key: { 'familyChild.branchId': 1, status: 1, createdAt: -1, _id: -1 },
    },
    {
      id: 'GENEALOGY_REQUEST_BRANCH_PARTNER',
      key: { 'familyPartner.branchId': 1, status: 1, createdAt: -1, _id: -1 },
    },
    {
      id: 'GENEALOGY_REQUEST_PARENT_PROCESS',
      key: { 'familyPartner.processId': 1 },
      sparse: true,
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
type Resolution = Pick<
  GenealogyRequest,
  'status' | 'closureReason' | 'responderName'
>;

function participant(
  animal: AnimalRow,
  owner: GenealogyOwnerStamp,
): GenealogyParticipant {
  return {
    animalId: animal.id,
    name: animal.name,
    code: animal.code,
    ...owner,
  };
}

function registeredMember(animal: AnimalRow): FamilyMember {
  return {
    id: animal.id,
    type: 'REGISTERED',
    name: animal.name,
    code: animal.code,
    ...(animal.birthDate && { birthDate: animal.birthDate }),
    ...animalLifeStatus(animal),
  };
}

function familyChildFingerprint(input: FamilyChildRequestInput): string {
  const child =
    input.child.type === 'REGISTERED'
      ? input.child.animalId
      : manualRelativeFields(input.animalId, {
          ...input.child.details,
          relationship: 'CHILD',
        });
  return createHash('sha256')
    .update(
      JSON.stringify([
        input.animalId,
        input.familyBranchId,
        input.partnerAnimalId,
        input.child.type,
        child,
        ...(input.associateConfirmed ? ['associate-confirmed'] : []),
        ...(input.linkExistingChild ? ['link-existing-child'] : []),
      ]),
    )
    .digest('hex');
}

@Injectable()
export class MongoGenealogyRequests
  implements GenealogyRequestStore, FamilyParentRequests, OnModuleInit
{
  private readonly logger = new Logger(MongoGenealogyRequests.name);
  private prepared = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly graph: MongoRegisteredGenealogy,
    private readonly branches: MongoFamilyBranches,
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
    input: GenealogyRequestCommand,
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

        if ('child' in input || 'parentAnimalId' in input) {
          const row =
            'parentAnimalId' in input
              ? await this.prepareFirstParent(
                  actorId,
                  requestId,
                  input,
                  session,
                )
              : await this.prepareFamilyChild(
                  actorId,
                  requestId,
                  input,
                  session,
                );
          if (row.status === 'ACCEPTED')
            await rows.insertOne(row, { session, ignoreUndefined: true });
          else await this.publish([row], session);
          return { row, created: true };
        }
        if ('candidateAnimalId' in input) {
          const row = await this.prepareFamilyPartner(
            actorId,
            requestId,
            input,
            session,
          );
          if (row.familyPartner?.process) return { row, created: true };
          if (row.status === 'ACCEPTED')
            await rows.insertOne(row, { session, ignoreUndefined: true });
          else await this.publish([row], session);
          return { row, created: true };
        }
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
        await this.fenceOwners(ids, animals, owners, session);

        const now = new Date();
        const at = now.toISOString();
        const link = this.buildLink(source, target, input.relationship, at);
        if (await this.graph.hasLink(link._id, session))
          throw new ConflictError('This genealogy relationship already exists');
        await this.ensureRequestSlotIsFree(link._id, at, session);
        const row: GenealogyRequest = {
          _id: requestId,
          senderId: actorId,
          recipientId: target.ownerId,
          source: participant(source, sourceOwner),
          target: participant(target, targetOwner),
          relationship: input.relationship,
          link,
          activeLinkId: link._id,
          status: 'PENDING',
          createdAt: at,
          expiresAt: genealogyExpiresAt(now),
        };
        await this.publish([row], session);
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

  applyCompletion(
    actorId: string,
    change: FamilyBranchChange,
    childIds: readonly string[],
  ) {
    return this.branches.apply(change, {
      afterWrite: async (session) => {
        for (const childId of childIds) {
          const row = await this.prepareFamilyChild(
            actorId,
            replacementChildRequestId(change.operationId, childId),
            {
              animalId: change.branch.root.id,
              familyBranchId: change.branch.id,
              child: { type: 'REGISTERED', animalId: childId },
              linkExistingChild: true,
            },
            session,
          );
          if (row.status === 'ACCEPTED')
            await this.rows().insertOne(row, {
              session,
              ignoreUndefined: true,
            });
          else await this.publish([row], session);
        }
      },
    });
  }

  async removeFamilyMember(actorId: string, command: FamilyRemovalCommand) {
    const { animalId, branchId, operationId, fingerprint } = command;
    const replay = (session?: ClientSession) =>
      this.branches.replay(animalId, operationId, fingerprint, session);
    try {
      await this.transaction(async (session) => {
        const actor = (await this.animals([animalId], session)).get(animalId);
        if (actor?.ownerId !== actorId)
          throw new ForbiddenError(
            'The initiating animal must belong to the requester',
          );
        if (await replay(session)) return;
        const previous = await this.branches.findInTransaction(
          branchId,
          session,
        );
        if (!previous)
          throw new ResourceNotFoundError('Family branch was not found');
        const plan = planFamilyRemoval(previous, command);
        const animals = await this.animals(
          [...new Set([...plan.affected, ...plan.manualOrigins])],
          session,
        );
        if (plan.manualOrigins.some((id) => !animals.has(id)))
          throw unavailable();
        const ids = [...animals.keys()];
        const owners = await this.owners(ids, session);
        await this.fenceOwners(ids, animals, owners, session);
        const actorName = await this.userName(actorId, session);
        await this.branches.saveRemoval(previous, plan, command, session);

        // One inbox item per account. For the initiator, keep the animal used in the request.
        const recipients = new Map([[actorId, animalId]]);
        for (const id of plan.affected) {
          const ownerId = owners.get(id)?.ownerId;
          if (ownerId && !recipients.has(ownerId)) recipients.set(ownerId, id);
        }
        const createdAt = new Date().toISOString();
        await this.notices().insertMany(
          Array.from(recipients, ([userId, recipientAnimalId]) => ({
            _id: uuidFromKey(`genealogy-removal/${userId}`, operationId),
            userId,
            animalId: recipientAnimalId,
            genealogyRemoval: { familyBranchId: branchId, actorName },
            type: GENEALOGY_REMOVAL_NOTICE,
            itemIds: [],
            title: 'Vínculo de genealogía eliminado',
            text: `${actorName ?? 'Un tutor'} eliminó un vínculo de genealogía.`,
            createdAt,
          })),
          { session },
        );
      });
    } catch (error) {
      if (!duplicateKey(error) || !(await replay())) throw error;
    }
  }

  async applyManualParent(
    actorId: string,
    change: FamilyBranchChange,
    childId: string,
  ) {
    const { operationId, fingerprint, branch, previous, manual } = change;
    if (!previous || !manual || !branch.partner) throw unavailable();
    const rootId = branch.root.id;
    const initiatingId = change.operationAnimalId ?? rootId;
    const candidateMember = branch.partner;
    const children = branch.children.filter(({ parentIds }) =>
      parentIds?.includes(manual._id),
    );
    const childIds = children
      .filter(({ type }) => type === 'REGISTERED')
      .map(({ id }) => id);
    const manualOrigins = children
      .filter(({ type }) => type === 'MANUAL')
      .map(({ treeAnimalId }) => treeAnimalId ?? rootId);
    const ids = [...new Set([rootId, ...childIds, ...manualOrigins])];
    const replay = (session?: ClientSession) =>
      this.branches.replay(initiatingId, operationId, fingerprint, session);
    try {
      return await this.transaction(async (session) => {
        const animals = await this.animals(ids, session);
        if (animals.get(initiatingId)?.ownerId !== actorId)
          throw new ForbiddenError(
            'The initiating animal must belong to the requester',
          );
        const replayed = await replay(session);
        if (replayed) return { branch: replayed, created: false };
        if (ids.some((id) => !animals.has(id)))
          throw new ResourceNotFoundError(
            'One of the genealogy animals was not found',
          );
        const current = await this.branches.findInTransaction(
          branch.id,
          session,
        );
        if (
          !current ||
          current.revision !== previous.revision ||
          current.partner ||
          current.pendingPartner
        )
          throw new ConflictError(
            'The family branch changed before completing the parent',
          );
        const owners = await this.owners(ids, session);
        await this.fenceOwners(ids, animals, owners, session);
        assertSameGenealogySpecies(
          [rootId, ...childIds].map((id) => animals.get(id)!),
        );
        const stamp = (id: string) =>
          participant(animals.get(id)!, owners.get(id)!);
        const root = stamp(rootId);
        const registeredChildren = childIds.map(stamp);
        const manualTrees = [...new Set(manualOrigins)].map(stamp);
        const affected = [
          stamp(initiatingId),
          root,
          ...registeredChildren,
          ...manualTrees,
        ];
        let saved: FamilyBranch;
        if (affected.every(({ ownerId }) => ownerId === actorId)) {
          await this.graph.lockTopology(session, this.connection);
          await this.assertProcessParents(rootId, registeredChildren, session);
          await this.branches.confirmPartner(
            current,
            branch,
            [],
            session,
            manual,
          );
          await this.notifyManualParent(
            operationId,
            actorId,
            branch.id,
            affected,
            manual.createdAt,
            session,
          );
          saved = branch;
        } else {
          // The registered root is the request target for owner checks. The proposed manual profile has its own identity.
          await this.prepareParentProcess(
            {
              actorId,
              requestId: operationId,
              animalId: initiatingId,
              selection: children.find(({ id }) => id === childId),
              manualProposal: {
                manual,
                member: candidateMember,
                trees: manualTrees,
              },
            },
            current,
            root,
            root,
            children,
            registeredChildren,
            animals,
            session,
          );
          const reserved = await this.branches.findInTransaction(
            branch.id,
            session,
          );
          if (!reserved) throw unavailable();
          saved = reserved;
        }
        await this.branches.recordOperation(
          operationId,
          initiatingId,
          fingerprint,
          saved,
          session,
        );
        return { branch: saved, created: true };
      });
    } catch (error) {
      if (!duplicateKey(error)) throw error;
      const saved = await replay();
      if (saved) return { branch: saved, created: false };
      throw new ConflictError(
        'The family branch already has a pending partner',
      );
    }
  }

  private async notifyManualParent(
    operationId: string,
    actorId: string,
    branchId: string,
    participants: GenealogyParticipant[],
    at: string,
    session: ClientSession,
  ) {
    const actorName = await this.userName(actorId, session);
    const recipients = new Map<string, string>();
    for (const { ownerId, animalId } of participants)
      if (!recipients.has(ownerId)) recipients.set(ownerId, animalId);
    await this.notices().insertMany(
      Array.from(recipients, ([userId, animalId]) => ({
        _id: uuidFromKey(`genealogy-addition/${userId}`, operationId),
        userId,
        animalId,
        genealogyAddition: { familyBranchId: branchId, actorName },
        type: GENEALOGY_ADDITION_NOTICE,
        itemIds: [],
        title: 'Progenitor agregado a la rama familiar',
        text: `${actorName ?? 'Un tutor'} agregó un progenitor manual a la rama familiar.`,
        createdAt: at,
      })),
      { session },
    );
  }

  async repairManualChild(
    actorId: string,
    animalId: string,
    branchId: string,
    childId: string,
    requestId: string,
  ) {
    await this.transaction(async (session) => {
      const branch = await this.branches.findInTransaction(branchId, session);
      const child = branch?.children.find(({ id }) => id === childId);
      if (
        !branch ||
        branch.root.id !== animalId ||
        child?.type !== 'MANUAL' ||
        (child.treeAnimalId ?? branch.root.id) !== animalId
      )
        throw new ResourceNotFoundError(
          'The manual child was not found in this branch',
        );
      const partner = branch.partner;
      if (!partner || branch.pendingPartner || branch.partnershipEnded)
        throw new ConflictError(
          'Confirm the second parent before linking this child',
        );
      const ids =
        partner.type === 'REGISTERED' ? [animalId, partner.id] : [animalId];
      const animals = await this.animals(ids, session);
      const source = animals.get(animalId);
      if (source?.ownerId !== actorId)
        throw new ForbiddenError(
          'The root animal must belong to the requester',
        );
      const parents = familyChildParentIds(branch, child);
      if (parents.includes(partner.id)) return;
      if (parents.length !== 1 || parents[0] !== animalId)
        throw new ConflictError(
          'The child needs a free parent slot and a confirmed link to the root',
        );
      const owners = await this.owners(ids, session);
      await this.fenceOwners(ids, animals, owners, session);
      assertSameGenealogySpecies([...animals.values()]);
      const target = animals.get(partner.id) ?? source;
      const now = new Date();
      const at = now.toISOString();
      const proposal: NonNullable<GenealogyRequest['familyChild']> = {
        branchId,
        fromRegisteredPair: false,
        member: child,
        partner,
        partnerEpoch: branch.partnerEpoch,
        linkExistingChild: true,
      };
      if (target.ownerId === actorId) {
        await this.acceptReplacementChild(
          branch,
          proposal,
          source,
          target,
          undefined,
          at,
          session,
        );
        return;
      }
      const previous = await this.rows().findOne(
        { _id: requestId, senderId: actorId },
        { session },
      );
      if (previous) {
        if (
          previous.familyChild?.partner?.id !== partner.id ||
          previous.familyChild.partnerEpoch !== branch.partnerEpoch
        )
          throw new ConflictError(
            'Idempotency-Key is already used for a different parent',
          );
        return;
      }
      const activeLinkId = registeredLinkId(partner.id, child.id, 'PARENT');
      await this.ensureRequestSlotIsFree(activeLinkId, at, session);
      await this.branches.fenceChildProposal(branch, session);
      await this.publish(
        [
          {
            _id: requestId,
            senderId: actorId,
            recipientId: target.ownerId,
            source: participant(source, owners.get(source.id)!),
            target: participant(target, owners.get(target.id)!),
            relationship: 'CHILD',
            activeLinkId,
            familyChild: proposal,
            status: 'PENDING',
            createdAt: at,
            expiresAt: genealogyExpiresAt(now),
          },
        ],
        session,
      );
    });
  }

  private async prepareFamilyPartner(
    actorId: string,
    requestId: string,
    input: FamilyPartnerRequestInput,
    session: ClientSession,
  ): Promise<GenealogyRequest> {
    const { animalId, candidateAnimalId, childAnimalId, manualChildId } = input;
    const selectedChildId = childAnimalId ?? manualChildId;
    if (input.rootAnimalId) {
      if (
        ![input.rootAnimalId, candidateAnimalId, childAnimalId].includes(
          animalId,
        )
      )
        throw new ResourceNotFoundError('Family branch was not found');
      const initiator = (await this.animals([animalId], session)).get(animalId);
      if (initiator?.ownerId !== actorId)
        throw new ForbiddenError(
          'The initiating animal must belong to the requester',
        );
    }
    const branch = input.familyBranchId
      ? await this.branches.findInTransaction(input.familyBranchId, session)
      : await this.branches.findByRegisteredChild(
          input.rootAnimalId,
          childAnimalId!,
          session,
        );
    if (
      !branch ||
      (branch.root.id !== animalId &&
        !(childAnimalId && candidateAnimalId === animalId) &&
        !branch.children.some(
          (child) => child.id === animalId && child.type === 'REGISTERED',
        ))
    )
      throw new ResourceNotFoundError('Family branch was not found');
    const familyBranchId = branch.id;
    if (branch.root.type === 'MANUAL')
      throw new ConflictError(
        'Adding a parent requires a registered branch root',
      );
    if (
      branch.partner ||
      branch.root.id === candidateAnimalId ||
      branch.children.some(({ id }) => id === candidateAnimalId)
    )
      throw new ConflictError(
        'The slot is filled or the proposed animal is already in this branch',
      );
    const eligible = branch.children.filter((child) => {
      const parents = familyChildParentIds(branch, child);
      return parents.length === 1 && parents[0] === branch.root.id;
    });
    const selection = selectedChildId
      ? eligible.filter(
          (child) =>
            child.id === selectedChildId &&
            (manualChildId
              ? child.type === 'MANUAL' &&
                (child.treeAnimalId ?? branch.root.id) === branch.root.id
              : child.type === 'REGISTERED'),
        )
      : eligible;
    if (selectedChildId && !selection.length)
      throw new ConflictError(
        'Select a confirmed child with only the branch root as parent',
      );
    const grouped =
      !input.inviteChildrenSeparately &&
      (eligible.length > 1 ||
        (!selectedChildId && eligible[0]?.type === 'REGISTERED'));
    const children = grouped ? eligible : selection;
    const childIds = children
      .filter(({ type }) => type === 'REGISTERED')
      .map(({ id }) => id);
    const ids = [branch.root.id, candidateAnimalId, ...childIds];
    const animals = await this.animals(ids, session);
    const source = animals.get(branch.root.id);
    const target = animals.get(candidateAnimalId);
    if (!source || !target || childIds.some((id) => !animals.has(id)))
      throw new ResourceNotFoundError(
        'One of the genealogy animals was not found',
      );
    if (animals.get(animalId)?.ownerId !== actorId)
      throw new ForbiddenError(
        'The initiating animal must belong to the requester',
      );
    const separately =
      !selectedChildId &&
      (input.inviteChildrenSeparately ||
        eligible.length !== branch.children.length ||
        childIds.some((id) => animals.get(id)!.ownerId !== actorId));
    if (!grouped && !selectedChildId && target.ownerId === actorId)
      throw new ConflictError(
        'Use the direct family branch operation for animals of the same owner',
      );
    const owners = await this.owners(ids, session);
    await this.fenceOwners(ids, animals, owners, session);
    assertSameGenealogySpecies([...animals.values()]);
    const root = participant(source, owners.get(source.id)!);
    const candidate = participant(target, owners.get(target.id)!);
    const registeredChildren = childIds.map((id) =>
      participant(animals.get(id)!, owners.get(id)!),
    );
    if (grouped)
      return this.prepareParentProcess(
        {
          actorId,
          requestId,
          animalId,
          selection: selectedChildId ? selection[0] : undefined,
        },
        branch,
        root,
        candidate,
        children,
        registeredChildren,
        animals,
        session,
      );
    let approvals: NonNullable<GenealogyRequest['familyPartner']>['approvals'];
    if (manualChildId) {
      if (
        !(await this.branches.hasRootManualChild(
          root.animalId,
          manualChildId,
          session,
        ))
      )
        throw new ResourceNotFoundError(
          'The manual child was not found in the originating tree',
        );
      approvals =
        candidate.ownerId === actorId
          ? []
          : [{ ownerId: candidate.ownerId, animalId: candidate.animalId }];
    } else if (childAnimalId) {
      const [child] = registeredChildren;
      const parents = await this.graph.confirmedParentIds(
        child.animalId,
        session,
      );
      if (parents.length !== 1 || parents[0] !== source.id)
        throw new ConflictError(
          'The child must have one confirmed registered parent in this branch',
        );
      const originatedWithRoot = animalId === root.animalId;
      const originatedWithChild = animalId === child.animalId;
      const priorConsent =
        (originatedWithRoot || originatedWithChild) &&
        (await this.hasPriorFirstParentConsent(
          root,
          child,
          familyBranchId,
          originatedWithChild,
          session,
        ));
      const voters = [
        ...(priorConsent && originatedWithChild ? [] : [root]),
        candidate,
        ...(priorConsent && originatedWithRoot ? [] : [child]),
      ];
      approvals = [
        ...new Map(
          voters
            .filter(({ ownerId }) => ownerId !== actorId)
            .map(({ ownerId, animalId }) => [ownerId, { ownerId, animalId }]),
        ).values(),
      ];
    }
    const now = new Date();
    const at = now.toISOString();
    const expiresAt = genealogyExpiresAt(now);
    const activeLinkId = 'family-partner:' + familyBranchId;
    await this.ensureRequestSlotIsFree(activeLinkId, at, session);
    if (childAnimalId)
      await this.ensureRequestSlotIsFree(
        registeredLinkId(candidateAnimalId, childAnimalId, 'PARENT'),
        at,
        session,
      );
    // The previous reservation may have been released by the expiry check.
    const available = await this.branches.findInTransaction(
      familyBranchId,
      session,
    );
    if (!available)
      throw new ResourceNotFoundError('Family branch was not found');
    await this.branches.reservePartner(
      available,
      {
        requestId,
        candidate: registeredMember(target),
        expiresAt,
        allowsChildWrites: true,
      },
      session,
    );
    const needsDecision = approvals?.length !== 0;
    const row: GenealogyRequest = {
      _id: requestId,
      senderId: actorId,
      recipientId: approvals?.[0]?.ownerId ?? target.ownerId,
      source: root,
      target: candidate,
      relationship: 'PARTNER',
      familyPartner: {
        branchId: familyBranchId,
        children,
        registeredChildren,
        ...(approvals && { initiatorAnimalId: animalId, approvals }),
        ...(separately && {
          inviteChildrenSeparately: true,
        }),
        separateRequested: !!input.inviteChildrenSeparately,
      },
      ...(needsDecision
        ? { activeLinkId, replayInitialStatus: true, status: 'PENDING' }
        : { status: 'ACCEPTED', resolvedAt: at }),
      createdAt: at,
      expiresAt,
    };
    if (!needsDecision)
      await this.acceptFamilyPartner(row, target, animals, at, session);
    return row;
  }

  private async prepareParentProcess(
    {
      actorId,
      requestId,
      animalId,
      selection,
      manualProposal,
    }: {
      actorId: string;
      requestId: string;
      animalId: string;
      selection?: FamilyMember;
      manualProposal?: {
        manual: ManualRelativeRecord;
        member: FamilyMember;
        trees: GenealogyParticipant[];
      };
    },
    branch: FamilyBranch,
    root: GenealogyParticipant,
    candidate: GenealogyParticipant,
    children: FamilyMember[],
    registeredChildren: GenealogyParticipant[],
    animals: ReadonlyMap<string, AnimalRow>,
    session: ClientSession,
  ) {
    const now = new Date();
    const at = now.toISOString();
    const expiresAt = genealogyExpiresAt(now);
    const activeLinkId = 'family-partner:' + branch.id;
    await this.ensureRequestSlotIsFree(activeLinkId, at, session);
    const available = await this.branches.findInTransaction(branch.id, session);
    if (!available)
      throw new ResourceNotFoundError('Family branch was not found');
    const registered = new Map(
      registeredChildren.map((child) => [child.animalId, child]),
    );
    const target = animals.get(candidate.animalId)!;
    const candidateMember = manualProposal?.member ?? registeredMember(target);
    const manualTrees = new Map(
      manualProposal?.trees.map((tree) => [tree.animalId, tree]),
    );
    await this.assertProcessParents(root.animalId, registeredChildren, session);
    const initiator =
      [root, candidate, ...registeredChildren].find(
        (animal) => animal.animalId === animalId,
      ) ?? root;
    const process: FamilyParentProcess = {
      id: requestId,
      status: 'PENDING',
      children: [],
    };
    const header: GenealogyRequest = {
      _id: requestId,
      senderId: actorId,
      recipientId: candidate.ownerId,
      source: root,
      target: candidate,
      relationship: 'PARTNER',
      activeLinkId,
      status: 'PENDING',
      createdAt: at,
      expiresAt,
      familyPartner: {
        branchId: branch.id,
        children,
        registeredChildren,
        initiatorAnimalId: animalId,
        initiator,
        process,
        ...(manualProposal && {
          manual: manualProposal.manual,
          manualCandidate: candidateMember,
          manualChildTrees: manualProposal.trees,
        }),
        ...(selection && {
          selection: { id: selection.id, type: selection.type },
        }),
      },
    };
    const rows: GenealogyRequest[] = [];
    for (const child of children) {
      const registeredChild = registered.get(child.id);
      const manualTree =
        child.type === 'MANUAL' &&
        manualTrees.get(child.treeAnimalId ?? root.animalId);
      const linkId = registeredChild
        ? registeredLinkId(candidateMember.id, child.id, 'PARENT')
        : undefined;
      if (linkId) {
        await this.ensureRequestSlotIsFree(linkId, at, session);
      }
      const guardian = registeredChild || manualTree;
      const approvals = [
        ...new Map(
          [
            root,
            ...(!manualProposal ? [candidate] : []),
            ...(guardian ? [guardian] : []),
          ]
            .filter(({ ownerId }) => ownerId !== actorId)
            .map(({ ownerId, animalId }) => [ownerId, { ownerId, animalId }]),
        ).values(),
      ];
      const id = replacementChildRequestId(requestId, child.id);
      process.children.push({
        childId: child.id,
        requestId: id,
        status: approvals.length ? 'PENDING' : 'READY',
      });
      rows.push({
        ...header,
        _id: id,
        recipientId: approvals[0]?.ownerId ?? actorId,
        activeLinkId: linkId,
        familyPartner: {
          branchId: branch.id,
          children: [child],
          registeredChildren: registeredChild ? [registeredChild] : [],
          initiatorAnimalId: animalId,
          initiator,
          approvals,
          processId: requestId,
          ...(manualProposal && { manualCandidate: candidateMember }),
          ...(manualTree && { manualChildTrees: [manualTree] }),
        },
      });
    }
    if (process.children.some(({ status }) => status === 'PENDING')) {
      header.replayInitialStatus = true;
      header.familyPartner!.initiallyReadyChildIds = process.children
        .filter(({ status }) => status === 'READY')
        .map(({ childId }) => childId);
    }
    await this.branches.reservePartner(
      available,
      { requestId, candidate: candidateMember, expiresAt, process },
      session,
    );
    await this.rows().insertOne(header, { session, ignoreUndefined: true });
    await this.publish(rows, session);
    if (process.children.every(({ status }) => status === 'READY')) {
      await this.acceptFamilyPartner(header, target, animals, at, session);
      return this.closeParentProcess(
        header,
        { status: 'ACCEPTED' },
        at,
        session,
      );
    }
    return header;
  }

  private async assertProcessParents(
    rootId: string,
    children: GenealogyParticipant[],
    session: ClientSession,
  ) {
    for (const { animalId } of children) {
      const parents = await this.graph.confirmedParentIds(animalId, session);
      if (parents.length !== 1 || parents[0] !== rootId)
        throw new ConflictError(
          'A child must have the branch root as its only confirmed registered parent',
        );
    }
  }

  private async hasPriorFirstParentConsent(
    root: GenealogyParticipant,
    child: GenealogyParticipant,
    branchId: string,
    initiatedByChild: boolean,
    session: ClientSession,
  ) {
    const options = { ...read, session };
    const sender = initiatedByChild ? child : root;
    const recipient = initiatedByChild ? root : child;
    const prior = await this.rows().findOne(
      {
        status: 'ACCEPTED',
        'familyChild.branchId': branchId,
        'familyChild.partner': null,
        'source.animalId': sender.animalId,
        'source.ownershipVersion': sender.ownershipVersion,
        senderId: sender.ownerId,
        recipientId: recipient.ownerId,
        'familyChild.registeredChild.animalId': child.animalId,
        'familyChild.registeredChild.ownerId': child.ownerId,
        'familyChild.registeredChild.ownershipVersion': child.ownershipVersion,
        ...(initiatedByChild && {
          'familyChild.initiatedByChild': true,
          'target.animalId': root.animalId,
          'target.ownerId': root.ownerId,
          'target.ownershipVersion': root.ownershipVersion,
        }),
      },
      options,
    );
    return (
      prior?.familyChild?.partner === null &&
      (initiatedByChild ||
        !!prior.familyChild.approvals?.some(
          ({ ownerId, animalId, decision }) =>
            ownerId === child.ownerId &&
            animalId === child.animalId &&
            decision === 'ACCEPT',
        ))
    );
  }

  private async prepareFirstParent(
    actorId: string,
    requestId: string,
    input: FirstParentRequestInput,
    session: ClientSession,
  ): Promise<GenealogyRequest> {
    const ids = [input.animalId, input.parentAnimalId];
    const animals = await this.animals(ids, session);
    const child = animals.get(input.animalId);
    const parent = animals.get(input.parentAnimalId);
    if (!child || !parent)
      throw new ResourceNotFoundError(
        'One of the genealogy animals was not found',
      );
    if (child.ownerId !== actorId)
      throw new ForbiddenError('The child must belong to the requester');
    const owners = await this.owners(ids, session);
    await this.fenceOwners(ids, animals, owners, session);
    if (!(await this.hasOpenFirstParentSlot(child.id, session)))
      throw new ConflictError('This animal already has a confirmed parent');

    const now = new Date();
    const at = now.toISOString();
    const pending = await this.rows().findOne(
      {
        'familyChild.initiatedByChild': true,
        'familyChild.registeredChild.animalId': child.id,
        status: 'PENDING',
      },
      { ...read, session },
    );
    if (pending?.activeLinkId)
      await this.ensureRequestSlotIsFree(pending.activeLinkId, at, session);

    const activeLinkId = this.buildLink(parent, child, 'CHILD', at)._id;
    await this.ensureRequestSlotIsFree(activeLinkId, at, session);
    const sameOwner = parent.ownerId === actorId;
    const source = participant(child, owners.get(child.id)!);
    const row: GenealogyRequest = {
      _id: requestId,
      senderId: actorId,
      recipientId: parent.ownerId,
      source,
      target: participant(parent, owners.get(parent.id)!),
      relationship: 'PARENT',
      familyChild: {
        branchId: uuidFromKey('family-branch', requestId),
        fromRegisteredPair: false,
        initiatedByChild: true,
        member: registeredMember(child),
        partner: null,
        registeredChild: source,
      },
      ...(sameOwner
        ? { status: 'ACCEPTED', resolvedAt: at }
        : { status: 'PENDING', activeLinkId, replayInitialStatus: true }),
      createdAt: at,
      expiresAt: genealogyExpiresAt(now),
    };
    if (sameOwner)
      await this.acceptFamilyChild(row, parent, child, child, at, session);
    return row;
  }

  private async prepareFamilyChild(
    actorId: string,
    requestId: string,
    input: FamilyChildRequestInput,
    session: ClientSession,
  ): Promise<GenealogyRequest> {
    const sourceId = input.animalId;
    const branch = input.familyBranchId
      ? await this.branches.findInTransaction(input.familyBranchId, session)
      : null;
    const fromRegisteredPair = !!input.partnerAnimalId;
    if (
      input.familyBranchId &&
      (!branch ||
        (branch.root.id !== sourceId &&
          (!branch.partner ||
            branch.partner.type !== 'REGISTERED' ||
            branch.partner.id !== sourceId ||
            input.associateConfirmed ||
            input.linkExistingChild)))
    )
      throw new ResourceNotFoundError('Family branch was not found');
    if (branch?.pendingPartner && !branch.pendingPartner.allowsChildWrites)
      throw new ConflictError(
        'The family branch is awaiting the proposed parent’s decision',
      );
    const partner = branch?.partner ?? null;
    const otherParentId =
      input.partnerAnimalId ??
      (partner?.type === 'REGISTERED'
        ? branch!.root.id === sourceId
          ? partner.id
          : branch!.root.id
        : undefined);
    const childId =
      input.child.type === 'REGISTERED' ? input.child.animalId : undefined;
    const existingChild = branch?.children.find(({ id }) => id === childId);
    if (
      childId &&
      (childId === sourceId ||
        childId === partner?.id ||
        childId === otherParentId ||
        (existingChild && !input.linkExistingChild))
    )
      throw new ConflictError('This animal is already in the family branch');
    if (input.linkExistingChild && (!branch || !partner || !existingChild))
      throw new ConflictError(
        'The branch must have a partner and contain the registered child',
      );
    if (
      input.linkExistingChild &&
      (familyChildParentIds(branch!, existingChild!).length >= 2 ||
        !familyChildParentIds(branch!, existingChild!).includes(sourceId))
    )
      throw new ConflictError(
        'The child needs a free parent slot and a confirmed link to the root',
      );

    const ids = [
      ...new Set(
        [sourceId, otherParentId, childId].filter((id): id is string => !!id),
      ),
    ];
    const animals = await this.animals(ids, session);
    const source = animals.get(sourceId);
    const otherParent = otherParentId ? animals.get(otherParentId) : undefined;
    const child = childId ? animals.get(childId) : undefined;
    if (!source || (otherParentId && !otherParent) || (childId && !child))
      throw new ResourceNotFoundError(
        'One of the genealogy animals was not found',
      );
    if (source.ownerId !== actorId)
      throw new ForbiddenError(
        'The source animal must belong to the requester',
      );

    assertSameGenealogySpecies([...animals.values()]);
    const approvals = [
      ...new Map(
        [child, otherParent]
          .filter((animal) => animal !== undefined)
          .filter(({ ownerId }) => ownerId !== actorId)
          .map(({ ownerId, id }) => [ownerId, { ownerId, animalId: id }]),
      ).values(),
    ];
    const immediate =
      input.associateConfirmed ||
      (input.linkExistingChild && !approvals.length);
    if (!immediate && !approvals.length)
      throw new ConflictError(
        'Use the direct family branch operation for animals of the same owner',
      );
    const owners = await this.owners(ids, session);
    await this.fenceOwners(ids, animals, owners, session);
    const now = new Date();
    const at = now.toISOString();
    const pair =
      fromRegisteredPair &&
      otherParent &&
      this.buildLink(source, otherParent, 'PARTNER', at);
    if (pair && !(await this.graph.hasLink(pair._id, session)))
      throw new ConflictError('The parents must be a confirmed genealogy pair');
    const branchId =
      branch?.id ??
      (pair
        ? uuidFromKey('family-branch', pair._id)
        : uuidFromKey('family-branch', requestId));
    if (pair) {
      const saved = await this.branches.findInTransaction(branchId, session);
      if (saved && (!saved.partner || saved.partnershipEnded))
        throw new ConflictError('Use the selected family branch ID');
    }
    const fingerprint = familyChildFingerprint(input);
    const manual =
      input.child.type === 'MANUAL'
        ? {
            ...manualRelativeFields(sourceId, {
              ...input.child.details,
              relationship: 'CHILD',
              familyPartnerId: otherParentId ?? partner?.id,
            }),
            _id: uuidFromKey('manual-child', requestId),
            animalId: sourceId,
            createdByUserId: actorId,
            fingerprint,
            createdAt: at,
          }
        : undefined;
    const member: FamilyMember = child
      ? registeredMember(child)
      : {
          id: manual!._id,
          name: manual!.name,
          type: 'MANUAL',
          treeAnimalId: sourceId,
          ...manualBirthView(manual!),
        };
    const target = otherParent ?? child!;
    const pendingApproval =
      child && child.ownerId !== actorId ? approvals : undefined;
    const row: GenealogyRequest = {
      _id: requestId,
      senderId: actorId,
      recipientId: immediate ? actorId : approvals[0].ownerId,
      source: participant(source, owners.get(sourceId)!),
      target: participant(target, owners.get(target.id)!),
      relationship: 'CHILD',
      familyChild: {
        branchId,
        fromRegisteredPair,
        fingerprint,
        member,
        ...(!fromRegisteredPair && {
          partner,
          partnerEpoch: branch?.partnerEpoch,
        }),
        ...(child && {
          registeredChild: participant(child, owners.get(child.id)!),
        }),
        ...(pendingApproval && !immediate && { approvals: pendingApproval }),
        ...(manual && { manual }),
        ...(input.linkExistingChild && { linkExistingChild: true }),
      },
      status: immediate ? 'ACCEPTED' : 'PENDING',
      ...(!immediate && { replayInitialStatus: true }),
      createdAt: at,
      expiresAt: genealogyExpiresAt(now),
    };
    if (input.associateConfirmed) {
      await this.graph.lockTopology(session, this.connection);
      const parentIds = await this.graph.confirmedParentIds(child!.id, session);
      if (!parentIds.includes(sourceId))
        throw new ConflictError(
          'A confirmed parental link is required to associate this child',
        );
      const selected = branch ?? {
        id: branchId,
        root: registeredMember(source),
        partner: null,
        children: [],
        revision: 0,
      };
      const confirmed = {
        ...selected,
        revision: selected.revision + 1,
        children: [...selected.children, { ...member, parentIds }],
      };
      await this.branches.appendApprovedChild(
        branch,
        confirmed,
        undefined,
        [],
        session,
      );
    } else if (input.linkExistingChild && immediate) {
      await this.acceptFamilyChild(row, source, target, child, at, session);
    } else {
      const activeLinkId = child
        ? input.linkExistingChild && partner?.type === 'MANUAL'
          ? registeredLinkId(partner.id, child.id, 'PARENT')
          : this.buildLink(otherParent ?? source, child, 'CHILD', at)._id
        : requestId;
      await this.ensureRequestSlotIsFree(activeLinkId, at, session);
      row.activeLinkId = activeLinkId;
      if (!branch && !pair)
        await this.branches.appendApprovedChild(
          null,
          {
            id: branchId,
            root: registeredMember(source),
            partner: null,
            children: [],
            revision: 1,
          },
          undefined,
          [],
          session,
        );
      else if (branch) await this.branches.fenceChildProposal(branch, session);
    }
    return row;
  }

  private async ensureRequestSlotIsFree(
    activeLinkId: string,
    at: string,
    session: ClientSession,
  ) {
    const pending = await this.rows().findOne(
      { activeLinkId, status: 'PENDING' },
      { session },
    );
    if (pending) {
      const [current] = await this.readCurrentStates([pending], at, session);
      if (current.status === 'PENDING')
        throw new ConflictError(
          'There is already a pending request for this relationship',
        );
      const resolving = pending.familyPartner?.processId
        ? await this.parentProcess(pending, session)
        : pending;
      await this.resolve(
        resolving,
        {
          status: current.status,
          ...(current.closureReason && {
            closureReason: current.closureReason,
          }),
        },
        at,
        session,
      );
    }
  }

  private async publish(rows: GenealogyRequest[], session: ClientSession) {
    if (!rows.length) return;
    await this.rows().insertMany(rows, { session, ignoreUndefined: true });
    const notices = rows.flatMap((row) =>
      (genealogyApprovers(row) ?? [row.target]).map((recipient) =>
        receivedGenealogyNotice(row, recipient),
      ),
    );
    if (!notices.length) return;
    await this.notices().insertMany(
      notices.map(({ received }) => received),
      { session },
    );
    await this.db()
      .collection<PushOutbox>('notification_outbox')
      .insertMany(
        notices.map(({ outbox }) => outbox),
        { session },
      );
  }

  async find(
    actorId: string,
    requestId: string,
  ): Promise<GenealogyRequest & { senderName: string | null }> {
    const row = await this.participantRequest(actorId, requestId);
    const [[visible], senderName] = await Promise.all([
      this.readCurrentStates([row], new Date().toISOString()),
      this.userName(row.senderId),
    ]);
    return { ...visible, senderName };
  }

  private async userName(userId: string, session?: ClientSession) {
    const user = await this.db()
      .collection<{ id: string; name?: string }>('users')
      .findOne(
        { id: userId },
        {
          ...(session ? { ...read, session } : majority),
          projection: { _id: 0, name: 1 },
        },
      );
    return (typeof user?.name === 'string' && user.name.trim()) || null;
  }

  async list(
    actorId: string,
    direction: GenealogyDirection,
    limit: number,
    after?: GenealogyRequestCursor,
    filter?: GenealogyRequestFilter,
  ) {
    const owner =
      direction === 'OUTGOING'
        ? { senderId: actorId }
        : {
            $or: [
              { recipientId: actorId },
              { 'familyChild.approvals.ownerId': actorId },
              { 'familyPartner.approvals.ownerId': actorId },
            ],
          };
    const pageAfter = after && {
      $or: [
        { createdAt: { $lt: after.at } },
        { createdAt: after.at, _id: { $lt: after.id } },
      ],
    };
    const branchId = filter?.familyBranchId;
    const scope: mongo.Filter<GenealogyRequest>[] = [
      owner,
      { 'familyPartner.process': { $exists: false } },
    ];
    if (pageAfter) scope.push(pageAfter);
    if (branchId)
      scope.push({
        $or: [
          { 'familyChild.branchId': branchId },
          { 'familyPartner.branchId': branchId },
        ],
      });
    if (filter?.status)
      scope.push({
        status: filter.status,
        expiresAt: { $gt: new Date().toISOString() },
      });
    const page = await this.rows()
      .find({ $and: scope }, majority)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray();
    return this.readCurrentStates(page, new Date().toISOString());
  }

  async act(actorId: string, requestId: string, action: GenealogyAction) {
    return this.transaction(async (session) => {
      const row = await this.participantRequest(actorId, requestId, session);
      const approvals = genealogyApprovals(row);
      const approval = approvals?.find(({ ownerId }) => ownerId === actorId);
      const authorized =
        action === 'CANCEL'
          ? actorId === row.senderId
          : row.familyPartner?.process
            ? false
            : approvals
              ? !!approval
              : actorId === row.recipientId;
      if (!authorized)
        throw new ForbiddenError(
          'This participant cannot perform the requested genealogy action',
        );
      if (row.status !== 'PENDING') return row;
      if (row.familyPartner?.processId || row.familyPartner?.process)
        return this.actOnParentProcess(row, actorId, action, session);
      const ids = genealogyParticipants(row).map(({ animalId }) => animalId);
      const owners = await this.owners(ids, session);
      const at = new Date().toISOString();
      const state = genealogyRequestState(row, at, owners);
      if (state.status !== 'PENDING')
        return this.resolve(row, state, at, session);
      if (!(await this.hasCurrentProposal(row, session)))
        return this.resolve(
          row,
          { status: 'CANCELLED', closureReason: 'BRANCH_CHANGED' },
          at,
          session,
        );

      const animals = await this.animals(ids, session);
      await this.fenceOwners(ids, animals, owners, session);
      const decisionAt = new Date().toISOString();
      if (row.expiresAt <= decisionAt)
        return this.resolve(row, { status: 'EXPIRED' }, decisionAt, session);
      if (approval?.decision && action !== 'CANCEL') {
        if (approval.decision !== action)
          throw new ConflictError('This tutor already recorded a decision');
        return row;
      }
      if (action === 'ACCEPT') this.assertRequestSpecies(row, animals);
      const responderName =
        action === 'CANCEL' ? null : await this.userName(actorId, session);
      if (approvals && approval && action !== 'CANCEL') {
        const updated = approvals.map((entry) =>
          entry.ownerId === actorId ? { ...entry, decision: action } : entry,
        );
        const partial =
          action === 'ACCEPT' &&
          updated.some(({ decision }) => decision !== 'ACCEPT');
        const result = await this.rows().updateOne(
          { _id: row._id, status: 'PENDING' },
          {
            $set: {
              [row.familyPartner
                ? 'familyPartner.approvals'
                : 'familyChild.approvals']: updated,
              ...(partial && { responderName }),
            },
          },
          { session },
        );
        if (result.modifiedCount !== 1)
          throw new ConflictError('The genealogy request was already resolved');
        if (row.familyPartner) row.familyPartner.approvals = updated;
        else row.familyChild!.approvals = updated;
        if (partial) {
          await this.notices().insertOne(
            genealogyPartialApprovalNotice(
              row,
              actorId,
              responderName,
              decisionAt,
            ),
            { session },
          );
          return { ...row, responderName };
        }
      }
      if (action === 'ACCEPT') {
        const source = animals.get(row.source.animalId)!;
        const target = animals.get(row.target.animalId)!;
        if (row.familyPartner) {
          await this.acceptFamilyPartner(
            row,
            target,
            animals,
            decisionAt,
            session,
          );
        } else if (row.familyChild) {
          const child = row.familyChild.registeredChild;
          await this.acceptFamilyChild(
            row,
            row.familyChild.initiatedByChild ? target : source,
            row.familyChild.initiatedByChild ? source : target,
            child && animals.get(child.animalId),
            decisionAt,
            session,
          );
        } else {
          const link = this.buildLink(
            source,
            target,
            row.relationship,
            decisionAt,
          );
          if (
            !row.link ||
            link._id !== row.link._id ||
            link.parentRole !== row.link.parentRole
          )
            throw new ConflictError(
              'The proposed relationship changed while pending',
            );
          await this.graph.saveLinkInTransaction(
            link,
            session,
            this.connection,
          );
        }
      }
      return this.resolve(
        row,
        {
          status: genealogyOutcome[action],
          ...(action !== 'CANCEL' && { responderName }),
        },
        decisionAt,
        session,
      );
    });
  }

  private async parentProcess(row: GenealogyRequest, session: ClientSession) {
    if (row.familyPartner?.process) return row;
    const header = await this.rows().findOne(
      {
        _id: row.familyPartner!.processId,
        'familyPartner.process': { $exists: true },
      },
      { session },
    );
    if (!header) throw unavailable();
    return header;
  }

  private async actOnParentProcess(
    row: GenealogyRequest,
    actorId: string,
    action: GenealogyAction,
    session: ClientSession,
  ) {
    const header = await this.parentProcess(row, session);
    const proposal = header.familyPartner!;
    const process = proposal.process!;
    const ids = genealogyParticipants(header).map(({ animalId }) => animalId);
    const owners = await this.owners(ids, session);
    let at = new Date().toISOString();
    const state = genealogyRequestState(header, at, owners);
    if (
      state.status !== 'PENDING' ||
      !(await this.hasCurrentProposal(header, session))
    ) {
      const outcome =
        state.status !== 'PENDING'
          ? state
          : {
              status: 'CANCELLED' as const,
              closureReason: 'BRANCH_CHANGED' as const,
            };
      await this.closeParentProcess(header, outcome, at, session);
      return (await this.rows().findOne({ _id: row._id }, { session }))!;
    }
    const animals = await this.animals(ids, session);
    await this.fenceOwners(ids, animals, owners, session);
    at = new Date().toISOString();
    if (header.expiresAt <= at || action === 'CANCEL') {
      await this.closeParentProcess(
        header,
        { status: header.expiresAt <= at ? 'EXPIRED' : 'CANCELLED' },
        at,
        session,
      );
      return (await this.rows().findOne({ _id: row._id }, { session }))!;
    }
    const approvals = row.familyPartner!.approvals!;
    const approval = approvals.find(({ ownerId }) => ownerId === actorId)!;
    if (approval.decision) {
      if (approval.decision !== action)
        throw new ConflictError('This tutor already recorded a decision');
      return row;
    }
    if (action === 'ACCEPT') this.assertRequestSpecies(header, animals);
    approval.decision = action;
    const responderName = await this.userName(actorId, session);
    const updated = await this.rows().updateOne(
      { _id: row._id, status: 'PENDING' },
      { $set: { 'familyPartner.approvals': approvals, responderName } },
      { session },
    );
    if (updated.modifiedCount !== 1)
      throw new ConflictError('The genealogy request was already resolved');
    row.responderName = responderName;
    if (action === 'REJECT') {
      await this.resolveRow(
        row,
        { status: 'REJECTED', responderName },
        at,
        session,
      );
      await this.closeParentProcess(
        header,
        { status: 'REJECTED' },
        at,
        session,
      );
      return { ...row, status: 'REJECTED' as const, resolvedAt: at };
    }
    if (approvals.every(({ decision }) => decision === 'ACCEPT')) {
      const child = process.children.find(
        ({ requestId }) => requestId === row._id,
      );
      if (!child) throw unavailable();
      child.status = 'READY';
      if (process.children.every(({ status }) => status === 'READY')) {
        await this.acceptFamilyPartner(
          header,
          animals.get(header.target.animalId)!,
          animals,
          at,
          session,
        );
        await this.closeParentProcess(
          header,
          { status: 'ACCEPTED' },
          at,
          session,
        );
        return { ...row, status: 'ACCEPTED' as const, resolvedAt: at };
      }
      const progress = await this.rows().updateOne(
        { _id: header._id, status: 'PENDING' },
        { $set: { 'familyPartner.process': process } },
        { session },
      );
      if (progress.modifiedCount !== 1) throw unavailable();
      await this.branches.updatePartnerProcess(
        proposal.branchId,
        process,
        session,
      );
    }
    await this.notices().insertOne(
      genealogyPartialApprovalNotice(row, actorId, responderName, at),
      { session },
    );
    return row;
  }

  private async closeParentProcess(
    header: GenealogyRequest,
    state: Resolution,
    at: string,
    session: ClientSession,
  ) {
    const process = header.familyPartner!.process!;
    const children = await this.rows()
      .find({ 'familyPartner.processId': header._id }, { session })
      .toArray();
    const childrenById = new Map(children.map((child) => [child._id, child]));
    if (childrenById.size !== process.children.length) throw unavailable();
    process.status = state.status;
    const terminal: Resolution =
      state.status === 'REJECTED' ||
      (state.status === 'CANCELLED' && !state.closureReason)
        ? { status: 'CANCELLED', closureReason: 'PROCESS_CLOSED' }
        : state;
    for (const member of process.children) {
      const child = childrenById.get(member.requestId);
      if (
        !child ||
        child.familyPartner?.children[0]?.id !== member.childId ||
        (state.status === 'ACCEPTED' &&
          (child.status !== 'PENDING' ||
            !child.familyPartner.approvals?.every(
              ({ decision }) => decision === 'ACCEPT',
            )))
      )
        throw unavailable();
      const resolved =
        child.status === 'PENDING'
          ? await this.resolveRow(child, terminal, at, session)
          : child;
      member.status = resolved.status;
    }
    return this.resolveRow(header, state, at, session);
  }

  private async acceptFamilyPartner(
    row: GenealogyRequest,
    target: AnimalRow,
    animals: ReadonlyMap<string, AnimalRow>,
    at: string,
    session: ClientSession,
  ) {
    const proposal = row.familyPartner!;
    const branch = await this.branches.findInTransaction(
      proposal.branchId,
      session,
    );
    if (!branch || !this.matchesPartnerProposal(row, branch))
      throw new ConflictError(
        'The proposed family branch changed while pending',
      );
    if (proposal.process) {
      if (proposal.manual)
        await this.graph.lockTopology(session, this.connection);
      await this.assertProcessParents(
        branch.root.id,
        proposal.registeredChildren,
        session,
      );
    } else if (
      proposal.initiatorAnimalId &&
      proposal.children[0].type === 'REGISTERED'
    ) {
      const childId = proposal.children[0].id;
      const parents = await this.graph.confirmedParentIds(childId, session);
      if (parents.length !== 1 || parents[0] !== branch.root.id)
        throw new ConflictError(
          'The child’s confirmed parents changed while pending',
        );
      await this.ensureRequestSlotIsFree(
        registeredLinkId(target.id, childId, 'PARENT'),
        at,
        session,
      );
    }
    const separately = proposal.inviteChildrenSeparately;
    const approved = new Set(
      separately ? [] : proposal.children.map(({ id }) => id),
    );
    const candidate = proposal.manualCandidate ?? registeredMember(target);
    const children = branch.children.map((child) => {
      const parentIds = familyChildParentIds(branch, child);
      return {
        ...child,
        parentIds: approved.has(child.id)
          ? [...parentIds, candidate.id]
          : parentIds,
      };
    });
    const confirmed: FamilyBranch = {
      id: branch.id,
      root: branch.root,
      children,
      partner: candidate,
      partnerConfirmedAt: at,
      revision: branch.revision + 1,
      partnerEpoch: row._id,
      ...(separately && { confirmedPartnerRequestId: row._id }),
    };
    const links =
      separately || proposal.manual
        ? []
        : proposal.registeredChildren.map(({ animalId }) =>
            this.buildLink(target, animals.get(animalId)!, 'CHILD', at),
          );
    const invitations = separately
      ? await this.prepareReplacementChildren(row, at, session)
      : [];
    if (proposal.manual) {
      await this.branches.confirmPartner(branch, confirmed, links, session, {
        ...proposal.manual,
        createdAt: at,
      });
      await this.notifyManualParent(
        row._id,
        row.senderId,
        branch.id,
        [proposal.initiator!, ...genealogyParticipants(row)],
        at,
        session,
      );
    } else
      await this.branches.confirmPartner(branch, confirmed, links, session);
    try {
      await this.publish(invitations, session);
    } catch (error) {
      if (duplicateKey(error))
        throw new ConflictError(
          'One child already has a pending genealogy request',
        );
      throw error;
    }
  }

  private matchesPartnerProposal(row: GenealogyRequest, branch: FamilyBranch) {
    return (
      branch.root.id === row.source.animalId &&
      !branch.partner &&
      branch.pendingPartner?.requestId ===
        (row.familyPartner!.processId ?? row._id) &&
      branch.pendingPartner.candidate.id ===
        (row.familyPartner!.manualCandidate?.id ?? row.target.animalId) &&
      row.familyPartner!.children.every((proposed) => {
        const child = branch.children.find(({ id }) => id === proposed.id);
        if (!child || child.type !== proposed.type) return false;
        const parents = familyChildParentIds(branch, child);
        return parents.length === 1 && parents[0] === branch.root.id;
      })
    );
  }

  private async prepareReplacementChildren(
    partnerRequest: GenealogyRequest,
    at: string,
    session: ClientSession,
  ) {
    const proposal = partnerRequest.familyPartner!;
    const registered = new Map(
      proposal.registeredChildren.map((child) => [child.animalId, child]),
    );
    const expiresAt = genealogyExpiresAt(new Date(at));
    const rows: GenealogyRequest[] = [];
    for (const member of proposal.children) {
      const id = replacementChildRequestId(partnerRequest._id, member.id);
      const registeredChild = registered.get(member.id);
      const approvals =
        registeredChild &&
        registeredChild.ownerId !== partnerRequest.senderId &&
        registeredChild.ownerId !== partnerRequest.recipientId
          ? [partnerRequest.target, registeredChild].map(
              ({ ownerId, animalId }) => ({ ownerId, animalId }),
            )
          : undefined;
      const activeLinkId = registeredChild
        ? registeredLinkId(partnerRequest.target.animalId, member.id, 'PARENT')
        : id;
      await this.ensureRequestSlotIsFree(activeLinkId, at, session);
      rows.push({
        _id: id,
        senderId: partnerRequest.senderId,
        recipientId: partnerRequest.recipientId,
        source: partnerRequest.source,
        target: partnerRequest.target,
        relationship: 'CHILD',
        activeLinkId,
        familyChild: {
          branchId: proposal.branchId,
          fromRegisteredPair: false,
          partnerRequestId: partnerRequest._id,
          member,
          ...(registeredChild && { registeredChild }),
          ...(approvals && { approvals }),
        },
        status: 'PENDING',
        createdAt: at,
        expiresAt,
      });
    }
    return rows;
  }

  private async acceptFamilyChild(
    request: GenealogyRequest,
    source: AnimalRow,
    target: AnimalRow,
    child: AnimalRow | undefined,
    at: string,
    session: ClientSession,
  ) {
    const proposal = request.familyChild!;
    const branch = await this.branches.findInTransaction(
      proposal.branchId,
      session,
    );
    if (
      proposal.fromRegisteredPair &&
      !(await this.graph.hasLink(
        this.buildLink(source, target, 'PARTNER', at)._id,
        session,
        request.createdAt,
      ))
    )
      throw new ConflictError('The parents must be a confirmed genealogy pair');
    if (branch) {
      const matchingParents =
        !branch.partnershipEnded &&
        (proposal.partner === null
          ? branch.root.id === source.id
          : proposal.partner !== undefined
            ? (branch.partner?.id ?? null) === (proposal.partner?.id ?? null) &&
              branch.partnerEpoch === proposal.partnerEpoch
            : branch.partner?.type === 'REGISTERED' &&
              [branch.root.id, branch.partner.id].includes(source.id) &&
              [branch.root.id, branch.partner.id].includes(target.id));
      if (!matchingParents)
        throw new ConflictError(
          'The family branch no longer has the proposed parents',
        );
      if (branch.pendingPartner && !branch.pendingPartner.allowsChildWrites)
        throw new ConflictError(
          'The family branch is awaiting the proposed parent’s decision',
        );
      if (proposal.partnerRequestId || proposal.linkExistingChild) {
        await this.acceptReplacementChild(
          branch,
          proposal,
          source,
          target,
          child,
          at,
          session,
        );
        return;
      }
    } else if (!proposal.fromRegisteredPair && !proposal.initiatedByChild) {
      throw new ConflictError('The family branch is no longer available');
    }
    if (
      branch?.partner?.id === proposal.member.id ||
      branch?.children.some(({ id }) => id === proposal.member.id)
    )
      throw new ConflictError('This animal is already in the family branch');
    const rootOnly = proposal.partner === null;
    const member = child ? registeredMember(child) : proposal.member;
    const root = branch?.root ?? registeredMember(source);
    const partner = branch
      ? branch.partner
      : rootOnly
        ? null
        : registeredMember(target);
    const confirmed: FamilyBranch = {
      ...branch,
      id: proposal.branchId,
      root,
      partner,
      children: [
        ...(branch?.children ?? []),
        {
          ...member,
          parentIds: rootOnly
            ? [source.id]
            : [root.id, ...(partner ? [partner.id] : [])],
        },
      ],
      revision: (branch?.revision ?? 0) + 1,
    };
    const links = child
      ? (!rootOnly && confirmed.partner?.type === 'REGISTERED'
          ? [source, target]
          : [source]
        ).map((parent) => this.buildLink(parent, child, 'CHILD', at))
      : [];
    try {
      await this.branches.appendApprovedChild(
        branch,
        confirmed,
        proposal.manual && {
          ...proposal.manual,
          createdAt: at,
          createdByUserId: request.senderId,
        },
        links,
        session,
      );
    } catch (error) {
      if (duplicateKey(error))
        throw new ConflictError(
          'The child is already assigned to a family branch',
        );
      throw error;
    }
  }

  private async acceptReplacementChild(
    branch: FamilyBranch,
    proposal: NonNullable<GenealogyRequest['familyChild']>,
    source: AnimalRow,
    target: AnimalRow,
    child: AnimalRow | undefined,
    at: string,
    session: ClientSession,
  ) {
    const member = branch.children.find(({ id }) => id === proposal.member.id);
    const partner = branch.partner;
    if (
      !partner ||
      (proposal.partnerRequestId &&
        branch.confirmedPartnerRequestId !== proposal.partnerRequestId) ||
      !member ||
      member.type !== proposal.member.type
    )
      throw new ConflictError(
        'The proposed child no longer belongs to this replacement',
      );
    const parents = familyChildParentIds(branch, member);
    if (parents.includes(partner.id)) return;
    if (parents.length !== 1 || parents[0] !== source.id)
      throw new ConflictError('A child can have at most two confirmed parents');
    const confirmed: FamilyBranch = {
      ...branch,
      revision: branch.revision + 1,
      children: branch.children.map((node) =>
        node.id === member.id
          ? { ...node, parentIds: [...parents, partner.id] }
          : node,
      ),
    };
    const links =
      child && partner.type === 'REGISTERED'
        ? [this.buildLink(target, child, 'CHILD', at)]
        : [];
    await this.branches.confirmReplacementChild(
      branch,
      confirmed,
      member,
      links,
      session,
    );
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
      $or: [
        { 'source.animalId': animalId },
        { 'target.animalId': animalId },
        { 'familyChild.registeredChild.animalId': animalId },
        { 'familyPartner.registeredChildren.animalId': animalId },
        { 'familyPartner.manualChildTrees.animalId': animalId },
      ],
    };
    await this.expireMatching(filter, at, session);
    const reserved = await this.rows()
      .find(
        {
          ...filter,
          expiresAt: { $gt: at },
          'familyPartner.branchId': { $exists: true },
        },
        { ...read, session },
      )
      .toArray();
    for (const row of reserved) {
      if (row.familyPartner?.process) {
        await this.closeParentProcess(
          row,
          { status: 'CANCELLED', closureReason: 'OWNER_CHANGED' },
          at,
          session,
        );
      } else {
        await this.releaseFamilyPartner(row, session);
      }
    }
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
      'familyPartner.processId': { $exists: false },
    };
    const cursor = this.rows()
      .find(dueFilter, { ...read, session })
      .sort({ expiresAt: 1, _id: 1 });
    const candidates = await (limit ? cursor.limit(limit) : cursor).toArray();
    for (const row of candidates) {
      if (row.familyPartner?.process)
        await this.closeParentProcess(row, { status: 'EXPIRED' }, at, session);
    }
    const due = candidates.filter((row) => !row.familyPartner?.process);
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
    for (const row of due) await this.releaseFamilyPartner(row, session);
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
      createdAt,
      status: 'PENDING' as const,
      expiresAt: { $gt: at },
    };
    const row = await this.rows().findOne(filter, { session });
    if (!row) return false;
    const approvals = genealogyApprovals(row);
    const canReceive = approvals
      ? approvals.some(
          ({ ownerId, animalId: approvedAnimalId, decision }) =>
            ownerId === recipientId &&
            approvedAnimalId === animalId &&
            !decision,
        )
      : row.recipientId === recipientId && row.target.animalId === animalId;
    if (!canReceive) return false;
    const ids = genealogyParticipants(row).map(({ animalId }) => animalId);
    const owners = await this.owners(ids, session);
    if (genealogyRequestState(row, at, owners).status !== 'PENDING')
      return false;
    if (!(await this.hasCurrentProposal(row, session))) return false;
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

  async fenceDecisionPush(
    requestId: string,
    userId: string,
    animalId: string,
    type: (typeof GENEALOGY_FINAL_DECISION_NOTICES)[number],
    resolvedAt: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw unavailable();
    const row = await this.rows().findOne(
      {
        _id: requestId,
        senderId: userId,
        resolvedAt,
        status: type === 'ANIMAL_GENEALOGY_ACCEPTED' ? 'ACCEPTED' : 'REJECTED',
      },
      { session },
    );
    if (!row) return false;
    const initiator = genealogyInitiator(row);
    if (initiator.animalId !== animalId || initiator.ownerId !== userId)
      return false;
    const current = await this.controls().updateOne(
      {
        animalId,
        ownerId: userId,
        ownershipVersion: initiator.ownershipVersion,
      },
      { $inc: { genealogyRequestRevision: 1 } },
      { session },
    );
    return current.modifiedCount === 1;
  }

  async fenceSiblingAdditionPush(
    animalId: string,
    relativeAnimalId: string,
    userId: string,
    createdAt: string,
    session: ClientSession,
    connection: Connection,
  ) {
    const ids = [animalId, relativeAnimalId].sort();
    await this.graph.lockTopology(session, connection);
    if (
      !(await this.graph.hasLink(
        registeredLinkId(animalId, relativeAnimalId, 'SIBLING'),
        session,
        createdAt,
      ))
    )
      return false;
    const owners = await this.owners(ids, session);
    if (ids.some((id) => owners.get(id)?.ownerId !== userId)) return false;
    for (const id of ids) {
      const current = await this.controls().updateOne(
        { animalId: id, ...owners.get(id)! },
        { $inc: { genealogyRequestRevision: 1 } },
        { session },
      );
      if (current.modifiedCount !== 1) throw unavailable();
    }
    return true;
  }

  private async replay(
    row: GenealogyRequest,
    input: GenealogyRequestCommand,
    session?: ClientSession,
  ) {
    const selectedChild = row.familyPartner?.process
      ? row.familyPartner.selection
      : row.familyPartner?.initiatorAnimalId
        ? row.familyPartner.children[0]
        : undefined;
    const same =
      'candidateAnimalId' in input
        ? !!row.familyPartner &&
          (input.familyBranchId
            ? row.familyPartner.branchId === input.familyBranchId
            : row.source.animalId === input.rootAnimalId) &&
          (row.familyPartner.initiatorAnimalId ?? row.source.animalId) ===
            input.animalId &&
          row.target.animalId === input.candidateAnimalId &&
          selectedChild?.id === (input.childAnimalId ?? input.manualChildId) &&
          (!selectedChild ||
            selectedChild.type ===
              (input.manualChildId ? 'MANUAL' : 'REGISTERED')) &&
          Boolean(
            row.familyPartner.separateRequested ??
            row.familyPartner.inviteChildrenSeparately,
          ) === Boolean(input.inviteChildrenSeparately)
        : 'parentAnimalId' in input
          ? row.familyChild?.initiatedByChild === true &&
            row.source.animalId === input.animalId &&
            row.target.animalId === input.parentAnimalId
          : 'child' in input
            ? row.familyChild?.fingerprint === familyChildFingerprint(input)
            : !row.familyChild &&
              !row.familyPartner &&
              row.source.animalId === input.animalId &&
              row.target.animalId === input.relativeAnimalId &&
              row.relationship === input.relationship;
    if (!same)
      throw new ConflictError(
        'Idempotency-Key is already used for another genealogy request',
      );
    if (row.replayInitialStatus) {
      const original = { ...row };
      delete original.resolvedAt;
      delete original.closureReason;
      if (row.familyPartner?.process) {
        const { process, initiallyReadyChildIds } = row.familyPartner;
        return {
          ...original,
          status: 'PENDING' as const,
          familyPartner: {
            ...row.familyPartner,
            process: {
              ...process,
              status: 'PENDING' as const,
              children: process.children.map((child) => ({
                ...child,
                status: initiallyReadyChildIds?.includes(child.childId)
                  ? ('READY' as const)
                  : ('PENDING' as const),
              })),
            },
          },
        };
      }
      return {
        ...original,
        status: 'PENDING' as const,
        ...(row.familyChild?.approvals && {
          familyChild: {
            ...row.familyChild,
            approvals: row.familyChild.approvals.map(
              ({ ownerId, animalId }) => ({ ownerId, animalId }),
            ),
          },
        }),
        ...(row.familyPartner?.approvals && {
          familyPartner: {
            ...row.familyPartner,
            approvals: row.familyPartner.approvals.map(
              ({ ownerId, animalId }) => ({ ownerId, animalId }),
            ),
          },
        }),
      };
    }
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
        $or: [
          { senderId: actorId },
          { recipientId: actorId },
          { 'familyChild.approvals.ownerId': actorId },
          { 'familyPartner.approvals.ownerId': actorId },
          {
            'familyPartner.initiatorAnimalId': { $exists: true },
            $or: [
              { 'source.ownerId': actorId },
              { 'familyPartner.registeredChildren.ownerId': actorId },
              { 'familyPartner.manualChildTrees.ownerId': actorId },
            ],
          },
        ],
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
        ? genealogyParticipants(row).map(({ animalId }) => animalId)
        : [],
    );
    const owners = ids.length
      ? await this.owners(ids, session)
      : new Map<string, GenealogyOwnerStamp>();
    const visible: GenealogyRequest[] = [];
    for (const row of rows) {
      const state = genealogyRequestState(row, at, owners);
      if (
        state.status === 'PENDING' &&
        !(await this.hasCurrentProposal(row, session))
      )
        visible.push({
          ...row,
          status: 'CANCELLED',
          closureReason: 'BRANCH_CHANGED',
        });
      else visible.push({ ...row, ...state });
    }
    return visible;
  }

  private async hasCurrentProposal(
    row: GenealogyRequest,
    session?: ClientSession,
  ) {
    if (row.familyPartner?.initiatorAnimalId) {
      const branch = await this.branches.findInTransaction(
        row.familyPartner.branchId,
        session,
      );
      return !!branch && this.matchesPartnerProposal(row, branch);
    }
    const proposal = row.familyChild;
    if (proposal?.initiatedByChild)
      return this.hasOpenFirstParentSlot(row.source.animalId, session);
    if (
      !proposal ||
      (proposal.partner === undefined && !proposal.partnerRequestId)
    )
      return true;
    const branch = await this.branches.findInTransaction(
      proposal.branchId,
      session,
    );
    if (!branch || branch.partnershipEnded) return false;
    if (
      proposal.linkExistingChild &&
      !branch.children.some(({ id }) => id === proposal.member.id)
    )
      return false;
    if (proposal.partnerRequestId)
      return branch.confirmedPartnerRequestId === proposal.partnerRequestId;
    if (proposal.partner === null)
      return branch.root.id === row.source.animalId;
    return (
      branch.partner?.id === proposal.partner?.id &&
      branch.partnerEpoch === proposal.partnerEpoch
    );
  }

  private async hasOpenFirstParentSlot(
    childId: string,
    session?: ClientSession,
  ) {
    return (
      !(await this.graph.confirmedParentIds(childId, session)).length &&
      !(await this.branches.findByRegisteredChild(undefined, childId, session))
    );
  }

  private async resolve(
    row: GenealogyRequest,
    state: Resolution,
    at: string,
    session: ClientSession,
  ) {
    return row.familyPartner?.process
      ? this.closeParentProcess(row, state, at, session)
      : this.resolveRow(row, state, at, session);
  }

  private async resolveRow(
    row: GenealogyRequest,
    state: Resolution,
    at: string,
    session: ClientSession,
  ) {
    const update = await this.rows().updateOne(
      { _id: row._id, status: 'PENDING' },
      {
        $set: {
          ...state,
          resolvedAt: at,
          ...(row.familyPartner?.process && {
            'familyPartner.process': row.familyPartner.process,
          }),
        },
        $unset: { activeLinkId: '' },
      },
      { session },
    );
    if (update.modifiedCount !== 1)
      throw new ConflictError('The genealogy request was already resolved');
    if (state.status !== 'ACCEPTED')
      await this.releaseFamilyPartner(row, session);
    const resolved = { ...row, ...state, resolvedAt: at };
    const notices =
      row.familyPartner?.process ||
      (row.familyPartner?.manualCandidate && state.status === 'ACCEPTED')
        ? []
        : genealogyResolutionNotices(resolved, state.status, at);
    if (notices.length) await this.notices().insertMany(notices, { session });
    const senderNotice = notices.find(
      ({ userId, type }) =>
        userId === resolved.senderId &&
        GENEALOGY_FINAL_DECISION_NOTICES.some((decision) => decision === type),
    );
    if (senderNotice)
      await this.db()
        .collection<PushOutbox>('notification_outbox')
        .insertOne(
          genealogyOutbox(senderNotice, GENEALOGY_DECISION_PUSH_PROTOCOL),
          { session },
        );
    return resolved;
  }

  private async releaseFamilyPartner(
    row: GenealogyRequest,
    session: ClientSession,
  ) {
    if (row.familyPartner && !row.familyPartner.processId)
      await this.branches.releasePartner(
        row.familyPartner.branchId,
        row._id,
        session,
      );
  }

  private buildLink(
    source: AnimalRow,
    target: AnimalRow,
    relationship: GenealogyRequestInput['relationship'],
    at: string,
  ) {
    assertSameGenealogySpecies([source, target]);
    return registeredLink(
      { id: source.id, sex: source.sex ?? '' },
      { id: target.id, sex: target.sex ?? '' },
      relationship,
      at,
    );
  }

  private assertRequestSpecies(
    row: GenealogyRequest,
    animals: ReadonlyMap<string, AnimalRow>,
  ) {
    // Manual child trees carry ownership context, not an extra parent or child.
    const registeredChild = row.familyChild?.registeredChild;
    const ids = new Set(
      [
        row.source,
        row.target,
        ...(registeredChild ? [registeredChild] : []),
        ...(row.familyPartner?.registeredChildren ?? []),
      ].map(({ animalId }) => animalId),
    );
    assertSameGenealogySpecies([...ids].map((id) => animals.get(id)!));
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
          projection: {
            _id: 0,
            id: 1,
            name: 1,
            code: 1,
            ownerId: 1,
            sex: 1,
            species: 1,
            birthDate: 1,
            ...animalLifeProjection,
          },
        },
      )
      .toArray();
    return new Map(rows.map((row) => [row.id, row]));
  }

  private async fenceOwners(
    ids: string[],
    animals: ReadonlyMap<string, AnimalRow>,
    owners: ReadonlyMap<string, GenealogyOwnerStamp>,
    session: ClientSession,
  ) {
    if (animals.size !== ids.length || owners.size !== ids.length)
      throw unavailable();
    for (const id of [...ids].sort()) {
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
