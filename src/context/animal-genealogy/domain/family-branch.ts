import type {
  AddManualRelative,
  ManualBirth,
  ManualRelativeRecord,
  ManualRelativeSex,
} from './manual-relative';
import type {
  GenealogyAnimalLifeStatus,
  RegisteredGenealogyLink,
} from './registered-genealogy';

export const FAMILY_BRANCH_STORE = Symbol('FamilyBranchStore');
export const FAMILY_BRANCH_COLLECTION = 'animal_genealogy_family_branches';

export type FamilyMemberInput =
  | { type: 'REGISTERED'; animalId: string }
  | {
      type: 'MANUAL';
      details: Omit<
        AddManualRelative,
        'anchorId' | 'relationship' | 'familyPartnerId'
      >;
    };

export type FamilyMember = GenealogyAnimalLifeStatus &
  ManualBirth & {
    type: 'REGISTERED' | 'MANUAL';
    id: string;
    name: string;
    code?: string;
    ownerName?: string;
    sex?: ManualRelativeSex | null;
    treeAnimalId?: string;
    parentIds?: string[];
  };

export type PendingFamilyPartner = {
  requestId: string;
  candidate: FamilyMember;
  expiresAt: string;
  allowsChildWrites?: true;
  process?: FamilyParentProcess;
};

export type FamilyParentProcess = {
  id: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
  children: {
    childId: string;
    requestId: string;
    status: FamilyParentProcess['status'] | 'READY';
  }[];
};

export type FamilyBranch = {
  id: string;
  root: FamilyMember;
  partner: FamilyMember | null;
  pendingPartner?: PendingFamilyPartner;
  confirmedPartnerRequestId?: string;
  partnerEpoch?: string;
  partnerConfirmedAt?: string;
  partnershipEnded?: true;
  children: FamilyMember[];
  revision: number;
};

export function familyChildParentIds(
  branch: FamilyBranch,
  child: FamilyMember,
) {
  return (
    child.parentIds ?? [
      branch.root.id,
      ...(branch.partner ? [branch.partner.id] : []),
    ]
  );
}

export function openPartnerSlot(branch: FamilyBranch): FamilyBranch {
  const fields = familyBranchView(branch);
  delete fields.partnershipEnded;
  delete fields.confirmedPartnerRequestId;
  return {
    ...fields,
    partner: null,
    children: branch.children.map((child) => ({
      ...child,
      parentIds: familyChildParentIds(branch, child),
    })),
  };
}

export function familyBranchView(branch: FamilyBranch) {
  const view = { ...branch };
  delete view.partnerEpoch;
  delete view.partnerConfirmedAt;
  return view;
}

export type FamilyBranchChange = {
  operationId: string;
  operationAnimalId?: string;
  fingerprint: string;
  branch: FamilyBranch;
  previous: FamilyBranch | null;
  manual?: ManualRelativeRecord;
  registeredLinks: RegisteredGenealogyLink[];
};

export interface FamilyBranchStore {
  removeManualRelative(animalId: string, relativeId: string): Promise<void>;
  find(rootId: string, branchId: string): Promise<FamilyBranch | null>;
  findReadable(
    animalId: string,
    branchId: string,
  ): Promise<FamilyBranch | null>;
  list(
    animalId: string,
    count: number,
    after?: string,
    actor?: string,
  ): Promise<FamilyBranch[]>;
  listArchived(
    periodId: string,
    count: number,
    after?: string,
  ): Promise<FamilyBranch[]>;
  replay(
    rootId: string,
    operationId: string,
    fingerprint: string,
  ): Promise<FamilyBranch | null>;
  apply(
    change: FamilyBranchChange,
  ): Promise<{ branch: FamilyBranch; created: boolean }>;
}
