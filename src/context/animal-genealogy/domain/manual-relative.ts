import type { ManualRelativePhoto } from './manual-relative-photo';

export const MANUAL_RELATIONSHIPS = [
  'FATHER',
  'MOTHER',
  'CHILD',
  'SIBLING',
  'PARTNER',
] as const;
export type ManualRelationship = (typeof MANUAL_RELATIONSHIPS)[number];

export const MANUAL_RELATIVE_SEXES = ['MALE', 'FEMALE'] as const;
export type ManualRelativeSex = (typeof MANUAL_RELATIVE_SEXES)[number];

export type ManualBirth = {
  birthDate?: string;
  unknownBirthDate?: boolean;
  approximateAgeMinMonths?: number;
  approximateAgeMaxMonths?: number;
};

export function manualBirthView({
  birthDate,
  unknownBirthDate,
  approximateAgeMinMonths,
  approximateAgeMaxMonths,
  approximateAgeMonths,
}: ManualBirth & { approximateAgeMonths?: number }): ManualBirth {
  if (birthDate && unknownBirthDate !== true) return { birthDate };
  const min = approximateAgeMinMonths ?? approximateAgeMonths;
  const max = approximateAgeMaxMonths ?? approximateAgeMonths;
  if (unknownBirthDate !== true && min == null && max == null) return {};
  return {
    unknownBirthDate: true,
    ...(min != null && { approximateAgeMinMonths: min }),
    ...(max != null && { approximateAgeMaxMonths: max }),
  };
}

export type AddManualRelative = ManualBirth & {
  anchorId?: string;
  familyPartnerId?: string;
  relationship: ManualRelationship;
  name: string;
  sex?: ManualRelativeSex;
  isAlive?: boolean;
  deathDate?: string;
};

export type ManualRelative = ManualBirth & {
  id: string;
  anchorId: string;
  familyPartnerId?: string;
  relationship: ManualRelationship;
  name: string;
  sex?: ManualRelativeSex;
  isAlive: boolean;
  deathDate?: string;
  createdAt: string;
  photoRevision?: string;
};

export type ManualRelativeRecord = Omit<
  ManualRelative,
  'id' | 'photoRevision'
> & {
  _id: string;
  animalId: string;
  fingerprint: string;
  createdByUserId?: string;
  detailsRevision?: number;
  photo?: ManualRelativePhoto;
  approximateAgeMonths?: number;
  removedAt?: string;
  detachedPartner?: true;
};

export type EditManualRelative = Omit<ManualBirth, 'birthDate'> & {
  name?: string;
  sex?: ManualRelativeSex | null;
  birthDate?: string | null;
  isAlive?: boolean;
  deathDate?: string | null;
};

export type ManualRelativeProfile = Pick<
  ManualRelativeRecord,
  'name' | 'sex' | 'isAlive' | 'deathDate' | 'approximateAgeMonths'
> &
  ManualBirth;

export const MANUAL_RELATIVE_STORE = Symbol('ManualRelativeStore');

export interface ManualRelativeStore {
  find(animalId: string, id: string): Promise<ManualRelativeRecord | null>;
  creatorId(relative: ManualRelativeRecord): Promise<string | null>;
  tutorName(creatorId: string): Promise<string | null>;
  updateProfile(
    current: ManualRelativeRecord,
    profile: ManualRelativeProfile,
    creatorId: string | null,
  ): Promise<ManualRelativeRecord | null>;
  list(
    animalId: string,
    limit: number,
    after?: string,
    scope?: 'TREE' | 'TRANSFER',
  ): Promise<ManualRelativeRecord[]>;
  save(
    relative: ManualRelativeRecord,
    manualDependencies?: readonly string[],
    registeredPartnerId?: string,
  ): Promise<{ record: ManualRelativeRecord; created: boolean }>;
  replacePhoto(
    animalId: string,
    id: string,
    expectedRevision: string,
    photo: ManualRelativePhoto,
  ): Promise<boolean>;
}
