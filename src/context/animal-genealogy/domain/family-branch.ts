import type {
  AddManualRelative,
  ManualRelativeRecord,
} from './manual-relative';
import type { RegisteredGenealogyLink } from './registered-genealogy';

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

export type FamilyMember = {
  type: 'REGISTERED' | 'MANUAL';
  id: string;
  name: string;
  code?: string;
  birthDate?: string;
  treeAnimalId?: string;
  parentIds?: string[];
};

export type PendingFamilyPartner = {
  requestId: string;
  candidate: FamilyMember;
  expiresAt: string;
};

export type FamilyBranch = {
  id: string;
  root: FamilyMember;
  partner: FamilyMember | null;
  pendingPartner?: PendingFamilyPartner;
  confirmedPartnerRequestId?: string;
  partnershipEnded?: true;
  children: FamilyMember[];
  revision: number;
};

export type FamilyBranchChange = {
  operationId: string;
  fingerprint: string;
  branch: FamilyBranch;
  previous: FamilyBranch | null;
  manual?: ManualRelativeRecord;
  registeredLinks: RegisteredGenealogyLink[];
};

export interface FamilyBranchStore {
  removeManualRelative(animalId: string, relativeId: string): Promise<void>;
  find(rootId: string, branchId: string): Promise<FamilyBranch | null>;
  list(
    animalId: string,
    count: number,
    after?: string,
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
