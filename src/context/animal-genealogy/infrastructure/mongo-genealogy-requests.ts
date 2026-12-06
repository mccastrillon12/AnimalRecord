import {
  HttpException,
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { InjectConnection } from '@nestjs/mongoose';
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
import type { NotificationRecord } from '../../notification/domain/notification';
import type { PushOutbox } from '../../notification/domain/notification-push';
import {
  genealogyResolutionNotices,
  receivedGenealogyNotice,
} from '../domain/genealogy-notices';
import {
  familyChildApprovers,
  genealogyExpiresAt,
  genealogyOutcome,
  genealogyParticipants,
  genealogyRequestState,
  replacementChildRequestId,
  type FamilyChildRequestInput,
  type FamilyPartnerRequestInput,
  type GenealogyAction,
  type GenealogyDirection,
  type GenealogyOwnerStamp,
  type GenealogyRequest,
  type GenealogyRequestCommand,
  type GenealogyRequestCursor,
  type GenealogyRequestInput,
  type GenealogyParticipant,
  type GenealogyRequestStore,
} from '../domain/genealogy-request';
import {
  registeredLink,
  registeredLinkId,
  type GenealogyAnimal,
} from '../domain/registered-genealogy';
import { manualRelativeFields } from '../application/animal-genealogy';
import type { FamilyBranch, FamilyMember } from '../domain/family-branch';
import { MongoFamilyBranches } from './mongo-family-branches';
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
      id: 'GENEALOGY_REQUEST_CHILD_APPROVER',
      key: { 'familyChild.approvals.ownerId': 1, createdAt: -1, _id: -1 },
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
      ]),
    )
    .digest('hex');
}

@Injectable()
export class MongoGenealogyRequests
  implements GenealogyRequestStore, OnModuleInit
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

        if ('child' in input) {
          const row = await this.prepareFamilyChild(
            actorId,
            requestId,
            input,
            session,
          );
          await this.publish([row], session);
          return { row, created: true };
        }
        if ('candidateAnimalId' in input) {
          const row = await this.prepareFamilyPartner(
            actorId,
            requestId,
            input,
            session,
          );
          await this.publish([row], session);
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

  private async prepareFamilyPartner(
    actorId: string,
    requestId: string,
    input: FamilyPartnerRequestInput,
    session: ClientSession,
  ): Promise<GenealogyRequest> {
    const { animalId, familyBranchId, candidateAnimalId } = input;
    const branch = await this.branches.findInTransaction(
      familyBranchId,
      session,
    );
    if (!branch || branch.root.id !== animalId)
      throw new ResourceNotFoundError('Family branch was not found');
    if (
      branch.partner ||
      branch.children.some(({ id }) => id === candidateAnimalId)
    )
      throw new ConflictError(
        'The slot is filled or the proposed animal is already in this branch',
      );
    const childIds = branch.children
      .filter(({ type }) => type === 'REGISTERED')
      .map(({ id }) => id);
    const ids = [animalId, candidateAnimalId, ...childIds];
    const animals = await this.animals(ids, session);
    const source = animals.get(animalId);
    const target = animals.get(candidateAnimalId);
    if (!source || !target || childIds.some((id) => !animals.has(id)))
      throw new ResourceNotFoundError(
        'One of the genealogy animals was not found',
      );
    if (
      source.ownerId !== actorId ||
      childIds.some((id) => animals.get(id)!.ownerId !== actorId)
    )
      throw new ForbiddenError(
        'The branch root and registered children must belong to the requester',
      );
    if (target.ownerId === actorId)
      throw new ConflictError(
        'Use the direct family branch operation for animals of the same owner',
      );
    const owners = await this.owners(ids, session);
    await this.fenceOwners(ids, animals, owners, session);
    const now = new Date();
    const at = now.toISOString();
    const expiresAt = genealogyExpiresAt(now);
    const activeLinkId = 'family-partner:' + familyBranchId;
    await this.ensureRequestSlotIsFree(activeLinkId, at, session);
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
      },
      session,
    );
    return {
      _id: requestId,
      senderId: actorId,
      recipientId: target.ownerId,
      source: participant(source, owners.get(animalId)!),
      target: participant(target, owners.get(candidateAnimalId)!),
      relationship: 'PARTNER',
      activeLinkId,
      familyPartner: {
        branchId: familyBranchId,
        children: branch.children,
        registeredChildren: childIds.map((id) =>
          participant(animals.get(id)!, owners.get(id)!),
        ),
        ...(input.inviteChildrenSeparately && {
          inviteChildrenSeparately: true,
        }),
      },
      status: 'PENDING',
      createdAt: at,
      expiresAt,
    };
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
    if (
      input.familyBranchId &&
      (!branch ||
        (branch.root.id !== sourceId && branch.partner?.id !== sourceId))
    )
      throw new ResourceNotFoundError('Family branch was not found');
    let targetId = input.partnerAnimalId;
    if (branch) {
      if (branch.partnershipEnded || branch.partner?.type !== 'REGISTERED')
        throw new ConflictError(
          'The source animal must be a member of a confirmed registered pair',
        );
      targetId =
        branch.root.id === sourceId ? branch.partner.id : branch.root.id;
    }
    if (!targetId || sourceId === targetId)
      throw new ConflictError('A confirmed registered pair is required');
    const childId =
      input.child.type === 'REGISTERED' ? input.child.animalId : undefined;
    if (
      childId &&
      (childId === sourceId ||
        childId === targetId ||
        branch?.children.some((child) => child.id === childId))
    )
      throw new ConflictError('This animal is already in the family branch');
    const ids = [sourceId, targetId, ...(childId ? [childId] : [])];
    const animals = await this.animals(ids, session);
    const source = animals.get(sourceId);
    const target = animals.get(targetId);
    const child = childId ? animals.get(childId) : undefined;
    if (!source || !target || (childId && !child))
      throw new ResourceNotFoundError(
        'One of the genealogy animals was not found',
      );
    if (source.ownerId !== actorId)
      throw new ForbiddenError(
        'The source animal must belong to the requester',
      );
    const approvals =
      child && child.ownerId !== actorId
        ? [
            ...new Map(
              [child, target]
                .filter(({ ownerId }) => ownerId !== actorId)
                .map(({ ownerId, id }) => [ownerId, { ownerId, animalId: id }]),
            ).values(),
          ]
        : undefined;
    if (source.ownerId === target.ownerId && !approvals)
      throw new ConflictError(
        'Use the direct family branch operation for animals of the same owner',
      );
    const owners = await this.owners(ids, session);
    await this.fenceOwners(ids, animals, owners, session);
    const now = new Date();
    const at = now.toISOString();
    const pair = this.buildLink(source, target, 'PARTNER', at);
    if (!branch && !(await this.graph.hasLink(pair._id, session)))
      throw new ConflictError('The parents must be a confirmed genealogy pair');
    const branchId = branch?.id ?? uuidFromKey('family-branch', pair._id);
    if (
      !branch &&
      (await this.branches.findInTransaction(branchId, session))
        ?.partnershipEnded
    )
      throw new ConflictError(
        'Start a new family branch for the renewed partnership',
      );
    const fingerprint = familyChildFingerprint(input);
    const manual =
      input.child.type === 'MANUAL'
        ? {
            ...manualRelativeFields(sourceId, {
              ...input.child.details,
              relationship: 'CHILD',
              familyPartnerId: targetId,
            }),
            _id: uuidFromKey('manual-child', requestId),
            animalId: sourceId,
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
        };
    const activeLinkId = child
      ? this.buildLink(target, child, 'CHILD', at)._id
      : requestId;
    await this.ensureRequestSlotIsFree(activeLinkId, at, session);
    return {
      _id: requestId,
      senderId: actorId,
      recipientId: approvals?.[0].ownerId ?? target.ownerId,
      source: participant(source, owners.get(sourceId)!),
      target: participant(target, owners.get(targetId)!),
      relationship: 'CHILD',
      activeLinkId,
      familyChild: {
        branchId,
        fromRegisteredPair: !branch,
        fingerprint,
        member,
        ...(child && {
          registeredChild: participant(child, owners.get(child.id)!),
        }),
        ...(approvals && { approvals }),
        ...(manual && { manual }),
      },
      status: 'PENDING',
      createdAt: at,
      expiresAt: genealogyExpiresAt(now),
    };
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
      await this.resolve(
        pending,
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
      (familyChildApprovers(row) ?? [row.target]).map((recipient) =>
        receivedGenealogyNotice(row, recipient),
      ),
    );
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
        : {
            $or: [
              { recipientId: actorId },
              { 'familyChild.approvals.ownerId': actorId },
            ],
          };
    const pageAfter = after && {
      $or: [
        { createdAt: { $lt: after.at } },
        { createdAt: after.at, _id: { $lt: after.id } },
      ],
    };
    const page = await this.rows()
      .find(pageAfter ? { $and: [owner, pageAfter] } : owner, majority)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .toArray();
    return this.readCurrentStates(page, new Date().toISOString());
  }

  async act(actorId: string, requestId: string, action: GenealogyAction) {
    return this.transaction(async (session) => {
      const row = await this.participantRequest(actorId, requestId, session);
      const familyChild = row.familyChild;
      const approvals = familyChild?.approvals;
      const approval = approvals?.find(({ ownerId }) => ownerId === actorId);
      const authorized =
        action === 'CANCEL'
          ? actorId === row.senderId
          : approvals
            ? !!approval
            : actorId === row.recipientId;
      if (!authorized)
        throw new ForbiddenError(
          'This participant cannot perform the requested genealogy action',
        );
      if (row.status !== 'PENDING') return row;
      const ids = genealogyParticipants(row).map(({ animalId }) => animalId);
      const owners = await this.owners(ids, session);
      const at = new Date().toISOString();
      const state = genealogyRequestState(row, at, owners);
      if (state.status !== 'PENDING')
        return this.resolve(row, state, at, session);

      const animals = await this.animals(ids, session);
      await this.fenceOwners(ids, animals, owners, session);
      const decisionAt = new Date().toISOString();
      if (row.expiresAt <= decisionAt)
        return this.resolve(row, { status: 'EXPIRED' }, decisionAt, session);
      if (familyChild && approvals && approval && action !== 'CANCEL') {
        if (approval.decision) {
          if (approval.decision !== action)
            throw new ConflictError('This tutor already recorded a decision');
          return row;
        }
        const updated = approvals.map((entry) =>
          entry.ownerId === actorId ? { ...entry, decision: action } : entry,
        );
        const result = await this.rows().updateOne(
          { _id: row._id, status: 'PENDING' },
          { $set: { 'familyChild.approvals': updated } },
          { session },
        );
        if (result.modifiedCount !== 1)
          throw new ConflictError('The genealogy request was already resolved');
        familyChild.approvals = updated;
        if (
          action === 'ACCEPT' &&
          updated.some(({ decision }) => decision !== 'ACCEPT')
        )
          return row;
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
            source,
            target,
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
        { status: genealogyOutcome[action] },
        decisionAt,
        session,
      );
    });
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
    if (
      !branch ||
      branch.root.id !== row.source.animalId ||
      branch.partner ||
      branch.pendingPartner?.requestId !== row._id ||
      branch.pendingPartner.candidate.id !== target.id ||
      branch.children.length !== proposal.children.length ||
      branch.children.some(
        (child, index) =>
          child.id !== proposal.children[index].id ||
          child.type !== proposal.children[index].type,
      )
    )
      throw new ConflictError(
        'The proposed family branch changed while pending',
      );
    const separately = proposal.inviteChildrenSeparately;
    const confirmed: FamilyBranch = {
      id: branch.id,
      root: branch.root,
      children: separately
        ? branch.children.map((child) => ({
            ...child,
            parentIds: [branch.root.id],
          }))
        : branch.children,
      partner: registeredMember(target),
      revision: branch.revision + 1,
      ...(separately && { confirmedPartnerRequestId: row._id }),
    };
    const links = separately
      ? []
      : proposal.registeredChildren.map(({ animalId }) =>
          this.buildLink(target, animals.get(animalId)!, 'CHILD', at),
        );
    const invitations = separately
      ? await this.prepareReplacementChildren(row, at, session)
      : [];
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
    const pair = this.buildLink(source, target, 'PARTNER', at);
    if (
      proposal.fromRegisteredPair &&
      !(await this.graph.hasLink(pair._id, session, request.createdAt))
    )
      throw new ConflictError('The parents must be a confirmed genealogy pair');
    if (branch) {
      const matchingParents =
        !branch.partnershipEnded &&
        branch.partner?.type === 'REGISTERED' &&
        [branch.root.id, branch.partner.id].includes(source.id) &&
        [branch.root.id, branch.partner.id].includes(target.id);
      if (!matchingParents)
        throw new ConflictError(
          'The family branch no longer has the proposed parents',
        );
      if (proposal.partnerRequestId) {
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
    } else if (!proposal.fromRegisteredPair) {
      throw new ConflictError('The family branch is no longer available');
    }
    if (branch?.children.some(({ id }) => id === proposal.member.id))
      throw new ConflictError('This animal is already in the family branch');
    const confirmed: FamilyBranch = {
      id: proposal.branchId,
      root: branch?.root ?? registeredMember(source),
      partner: branch?.partner ?? registeredMember(target),
      children: [
        ...(branch?.children ?? []),
        child ? registeredMember(child) : proposal.member,
      ],
      revision: (branch?.revision ?? 0) + 1,
      ...(branch?.confirmedPartnerRequestId && {
        confirmedPartnerRequestId: branch.confirmedPartnerRequestId,
      }),
    };
    const links = child
      ? [source, target].map((parent) =>
          this.buildLink(parent, child, 'CHILD', at),
        )
      : [];
    try {
      await this.branches.appendApprovedChild(
        branch,
        confirmed,
        proposal.manual && { ...proposal.manual, createdAt: at },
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
    if (
      branch.confirmedPartnerRequestId !== proposal.partnerRequestId ||
      !member?.parentIds?.includes(source.id) ||
      member.type !== proposal.member.type
    )
      throw new ConflictError(
        'The proposed child no longer belongs to this replacement',
      );
    if (member.parentIds.includes(target.id)) return;
    const confirmed: FamilyBranch = {
      ...branch,
      revision: branch.revision + 1,
      children: branch.children.map((node) =>
        node.id === member.id
          ? { ...node, parentIds: [source.id, target.id] }
          : node,
      ),
    };
    const links = child ? [this.buildLink(target, child, 'CHILD', at)] : [];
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
    for (const row of reserved) await this.releaseFamilyPartner(row, session);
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
    const approvals = row.familyChild?.approvals;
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
    input: GenealogyRequestCommand,
    session?: ClientSession,
  ) {
    const same =
      'candidateAnimalId' in input
        ? row.familyPartner?.branchId === input.familyBranchId &&
          row.source.animalId === input.animalId &&
          row.target.animalId === input.candidateAnimalId &&
          Boolean(row.familyPartner.inviteChildrenSeparately) ===
            Boolean(input.inviteChildrenSeparately)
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
    if (state.status !== 'ACCEPTED')
      await this.releaseFamilyPartner(row, session);
    const notices = genealogyResolutionNotices(row, state.status, at);
    if (notices.length) await this.notices().insertMany(notices, { session });
    return { ...row, ...state, resolvedAt: at };
  }

  private async releaseFamilyPartner(
    row: GenealogyRequest,
    session: ClientSession,
  ) {
    if (row.familyPartner)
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
          projection: {
            _id: 0,
            id: 1,
            name: 1,
            code: 1,
            ownerId: 1,
            sex: 1,
            birthDate: 1,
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
