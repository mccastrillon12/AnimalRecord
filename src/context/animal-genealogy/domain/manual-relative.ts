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

export type AddManualRelative = {
  anchorId?: string;
  relationship: ManualRelationship;
  name: string;
  sex?: ManualRelativeSex;
  birthDate?: string;
  isAlive?: boolean;
  deathDate?: string;
};

export type ManualRelative = {
  id: string;
  anchorId: string;
  relationship: ManualRelationship;
  name: string;
  sex?: ManualRelativeSex;
  birthDate?: string;
  isAlive: boolean;
  deathDate?: string;
  createdAt: string;
};

export type ManualRelativeRecord = Omit<ManualRelative, 'id'> & {
  _id: string;
  animalId: string;
  fingerprint: string;
};

export const MANUAL_RELATIVE_STORE = Symbol('ManualRelativeStore');

export interface ManualRelativeStore {
  find(animalId: string, id: string): Promise<ManualRelativeRecord | null>;
  list(
    animalId: string,
    limit: number,
    after?: string,
  ): Promise<ManualRelativeRecord[]>;
  save(
    relative: ManualRelativeRecord,
  ): Promise<{ record: ManualRelativeRecord; created: boolean }>;
}
