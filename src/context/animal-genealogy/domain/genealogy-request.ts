import type { RegisteredRelationship } from './registered-genealogy';
import type { RegisteredGenealogyLink } from './registered-genealogy';
import type {
  FamilyBranchChange,
  FamilyBranchStore,
  FamilyMember,
  FamilyMemberInput,
  FamilyParentProcess,
} from './family-branch';
import type { ManualRelativeRecord } from './manual-relative';
import type { FamilyRemovalCommand } from './family-removal';
import { v5 as uuidFromKey } from 'uuid';

export const GENEALOGY_REQUESTS = Symbol('GenealogyRequests');
export const GENEALOGY_REQUEST_DIRECTIONS = ['INCOMING', 'OUTGOING'] as const;
export const GENEALOGY_DECISIONS = ['ACCEPT', 'REJECT'] as const;
export type GenealogyDirection = (typeof GENEALOGY_REQUEST_DIRECTIONS)[number];
export type GenealogyAction = (typeof GENEALOGY_DECISIONS)[number] | 'CANCEL';
export type GenealogyStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';
export const genealogyOutcome = {
  ACCEPT: 'ACCEPTED',
  REJECT: 'REJECTED',
  CANCEL: 'CANCELLED',
} as const;

export type GenealogyRequestInput = {
  animalId: string;
  relativeAnimalId: string;
  relationship: RegisteredRelationship;
};
export type FamilyChildRequestInput = {
  animalId: string;
  familyBranchId?: string;
  partnerAnimalId?: string;
  child: FamilyMemberInput;
  associateConfirmed?: boolean;
  linkExistingChild?: boolean;
};
export type FirstParentRequestInput = {
  animalId: string;
  parentAnimalId: string;
};
export type FamilyPartnerRequestInput = {
  animalId: string;
  familyBranchId?: string;
  rootAnimalId?: string;
  candidateAnimalId: string;
  childAnimalId?: string;
  manualChildId?: string;
  inviteChildrenSeparately?: boolean;
};
export type GenealogyRequestCommand =
  | GenealogyRequestInput
  | FirstParentRequestInput
  | FamilyChildRequestInput
  | FamilyPartnerRequestInput;
export type GenealogyParticipant = {
  animalId: string;
  code: string;
  name: string;
  ownerId: string;
  ownershipVersion: number;
};
export type FamilyChildApproval = {
  ownerId: string;
  animalId: string;
  decision?: (typeof GENEALOGY_DECISIONS)[number];
};
export type GenealogyRequest = {
  _id: string;
  senderId: string;
  recipientId: string;
  source: GenealogyParticipant;
  target: GenealogyParticipant;
  relationship: RegisteredRelationship;
  link?: RegisteredGenealogyLink;
  familyChild?: {
    branchId: string;
    fromRegisteredPair: boolean;
    fingerprint?: string;
    member: FamilyMember;
    partnerRequestId?: string;
    partner?: FamilyMember | null;
    partnerEpoch?: string;
    linkExistingChild?: true;
    initiatedByChild?: true;
    registeredChild?: GenealogyParticipant;
    approvals?: FamilyChildApproval[];
    manual?: ManualRelativeRecord;
  };
  familyPartner?: {
    branchId: string;
    children: FamilyMember[];
    registeredChildren: GenealogyParticipant[];
    manualCandidate?: FamilyMember;
    manual?: ManualRelativeRecord;
    manualChildTrees?: GenealogyParticipant[];
    initiatorAnimalId?: string;
    initiator?: GenealogyParticipant;
    approvals?: FamilyChildApproval[];
    inviteChildrenSeparately?: true;
    separateRequested?: boolean;
    process?: FamilyParentProcess;
    initiallyReadyChildIds?: string[];
    processId?: string;
    selection?: { id: string; type: FamilyMember['type'] };
  };
  activeLinkId?: string;
  status: GenealogyStatus;
  createdAt: string;
  expiresAt: string;
  resolvedAt?: string;
  responderName?: string | null;
  closureReason?: 'OWNER_CHANGED' | 'BRANCH_CHANGED' | 'PROCESS_CLOSED';
  inboundPushRevision?: number;
  replayInitialStatus?: true;
};

export function genealogyApprovals(row: GenealogyRequest) {
  return row.familyPartner?.approvals ?? row.familyChild?.approvals;
}

export function genealogyApprovers(row: GenealogyRequest) {
  const approvals = genealogyApprovals(row);
  if (!approvals) return;
  const participants = genealogyParticipants(row);
  return approvals.map(
    ({ animalId }) =>
      participants.find((animal) => animal.animalId === animalId)!,
  );
}

export function genealogyInitiator(row: GenealogyRequest) {
  if (row.familyPartner?.initiator) return row.familyPartner.initiator;
  const animalId = row.familyPartner?.initiatorAnimalId;
  return (
    genealogyParticipants(row).find((animal) => animal.animalId === animalId) ??
    row.source
  );
}
export type GenealogyRequestCursor = { at: string; id: string };
export type GenealogyRequestFilter = {
  familyBranchId?: string;
  status?: 'PENDING';
};
export type GenealogyOwnerStamp = Pick<
  GenealogyParticipant,
  'ownerId' | 'ownershipVersion'
>;

export function genealogyExpiresAt(createdAt: Date): string {
  return new Date(createdAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
}

export function replacementChildRequestId(
  partnerRequestId: string,
  childId: string,
) {
  return uuidFromKey(
    `https://animalrecord.app/genealogy/requests/${partnerRequestId}/child/${childId}`,
    uuidFromKey.URL,
  );
}

export function genealogyParticipants(
  row: GenealogyRequest,
): GenealogyParticipant[] {
  const child = row.familyChild?.registeredChild;
  return [
    ...new Map(
      [
        row.source,
        row.target,
        ...(child ? [child] : []),
        ...(row.familyPartner?.registeredChildren ?? []),
        ...(row.familyPartner?.manualChildTrees ?? []),
      ].map((participant) => [participant.animalId, participant]),
    ).values(),
  ];
}

export function genealogyRequestState(
  row: GenealogyRequest,
  at: string,
  owners: ReadonlyMap<string, GenealogyOwnerStamp>,
): Pick<GenealogyRequest, 'status' | 'closureReason'> {
  if (row.status !== 'PENDING')
    return {
      status: row.status,
      ...(row.closureReason && { closureReason: row.closureReason }),
    };
  if (row.expiresAt <= at) return { status: 'EXPIRED' };
  const stale = genealogyParticipants(row).some((animal) => {
    const current = owners.get(animal.animalId);
    return (
      current?.ownerId !== animal.ownerId ||
      current.ownershipVersion !== animal.ownershipVersion
    );
  });
  return stale
    ? { status: 'CANCELLED', closureReason: 'OWNER_CHANGED' }
    : { status: 'PENDING' };
}

export interface GenealogyRequestStore {
  create(
    actorId: string,
    requestId: string,
    input: GenealogyRequestCommand,
  ): Promise<{ row: GenealogyRequest; created: boolean }>;
  find(
    actorId: string,
    requestId: string,
  ): Promise<GenealogyRequest & { senderName: string | null }>;
  list(
    actorId: string,
    direction: GenealogyDirection,
    limit: number,
    after?: GenealogyRequestCursor,
    filter?: GenealogyRequestFilter,
  ): Promise<GenealogyRequest[]>;
  act(
    actorId: string,
    requestId: string,
    action: GenealogyAction,
  ): Promise<GenealogyRequest>;
  expireBatch(limit: number): Promise<void>;
}

export interface FamilyParentRequests {
  removeFamilyMember(
    actorId: string,
    command: FamilyRemovalCommand,
  ): Promise<void>;
  applyCompletion(
    actorId: string,
    change: FamilyBranchChange,
    childIds: readonly string[],
  ): ReturnType<FamilyBranchStore['apply']>;
  applyManualParent(
    actorId: string,
    change: FamilyBranchChange,
    childId: string,
  ): ReturnType<FamilyBranchStore['apply']>;
  repairManualChild(
    actorId: string,
    animalId: string,
    branchId: string,
    childId: string,
    requestId: string,
  ): Promise<void>;
}
