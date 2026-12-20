import { v5 as uuidFromKey } from 'uuid';
import { canonicalAnimalSpecies } from '../../animal/domain/animalSpecies';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import {
  MANUAL_RELATIONSHIPS,
  type ManualRelativeSex,
} from './manual-relative';

export const REGISTERED_GENEALOGY = Symbol('RegisteredGenealogy');
export const REGISTERED_RELATIONSHIPS = [
  ...MANUAL_RELATIONSHIPS,
  'PARENT',
] as const;
export type RegisteredRelationship = (typeof REGISTERED_RELATIONSHIPS)[number];

export type GenealogyAnimal = {
  id: string;
  name: string;
  code: string;
  ownerId: string;
  profilePictureUrl?: string;
  birthDate?: string;
  sex?: string | null;
  species?: string | null;
  unknownBirthDate?: boolean;
  approximateAgeMinMonths?: number;
  approximateAgeMaxMonths?: number;
  isActive?: boolean;
  deactivationReason?: string;
  deathDate?: string | null;
  deactivatedAt?: Date | string | null;
};

export function assertSameGenealogySpecies(
  animals: { species?: string | null }[],
) {
  if (animals.length < 2) return;
  const species = new Set(
    animals.map((animal) => canonicalAnimalSpecies(animal.species)),
  );
  if (species.has(null)) throw new ConflictError('GENEALOGY_SPECIES_UNKNOWN');
  if (species.size > 1) throw new ConflictError('GENEALOGY_SPECIES_MISMATCH');
}

export type GenealogyAnimalSummary = Pick<
  GenealogyAnimal,
  'id' | 'name' | 'code' | 'birthDate'
> &
  GenealogyAnimalLifeStatus & {
    ownerName?: string;
    sex?: ManualRelativeSex | null;
  };
export type ConnectedGenealogyAnimal = Omit<
  GenealogyAnimalSummary,
  'birthDate'
> & {
  birthDate?: string | null;
  unknownBirthDate?: true;
  approximateAgeMinMonths?: number;
  approximateAgeMaxMonths?: number;
};
export type GenealogyAnimalLifeStatus = {
  isAlive?: boolean;
  deathDate?: string | null;
};

export type GenealogyOwnerPreview = { ownerName?: string; ownerEmail?: string };

export function genealogyApproximateAge({
  birthDate,
  unknownBirthDate,
  approximateAgeMinMonths,
  approximateAgeMaxMonths,
}: Pick<
  GenealogyAnimal,
  | 'birthDate'
  | 'unknownBirthDate'
  | 'approximateAgeMinMonths'
  | 'approximateAgeMaxMonths'
>) {
  if (
    unknownBirthDate !== true &&
    (birthDate ||
      (approximateAgeMinMonths == null && approximateAgeMaxMonths == null))
  )
    return undefined;
  return {
    unknownBirthDate: true as const,
    approximateAgeMinMonths: approximateAgeMinMonths ?? undefined,
    approximateAgeMaxMonths: approximateAgeMaxMonths ?? undefined,
  };
}

export function genealogyAnimalSummary({
  id,
  name,
  code,
  birthDate,
  isAlive,
  deathDate,
  ownerName,
  sex,
}: Omit<GenealogyAnimalSummary, 'sex'> & {
  sex?: string | null;
}): GenealogyAnimalSummary {
  return {
    id,
    name,
    code,
    ...(birthDate && { birthDate }),
    ...(isAlive !== undefined && { isAlive }),
    ...(deathDate !== undefined && { deathDate }),
    ...(ownerName && { ownerName }),
    ...(sex !== undefined && { sex: genealogySex(sex) }),
  };
}

export type RegisteredGenealogyLink = {
  _id: string;
  leftId: string;
  rightId: string;
  kind: 'PARENT' | 'SIBLING' | 'PARTNER';
  parentRole?: 'FATHER' | 'MOTHER';
  createdAt: string;
};

export type RegisteredGenealogyLinkView = {
  id: string;
  relativeAnimalId: string;
  relationship: RegisteredRelationship;
  createdAt?: string;
  animal?: GenealogyAnimalSummary;
};

export interface RegisteredGenealogyStore {
  findAnimalByCode(code: string): Promise<GenealogyAnimal | null>;
  findOwnerPreviews(
    ownerIds: readonly string[],
  ): Promise<ReadonlyMap<string, GenealogyOwnerPreview>>;
  findConnectedAnimalSummaries(
    ids: readonly string[],
    actor: string,
  ): Promise<ConnectedGenealogyAnimal[]>;
  hasConfirmedConnection(
    animalId: string,
    relativeId: string,
  ): Promise<boolean>;
  connectedSiblingParents(
    animalId: string,
    relativeId: string,
  ): Promise<{ id: string; manual: boolean }[]>;
  hasConfirmedPartnerPair(
    animalId: string,
    partnerId: string,
  ): Promise<boolean>;
  findAnimalsByCodePrefix(
    prefix: string,
    excludeAnimalId: string,
  ): Promise<GenealogyAnimal[]>;
  saveLink(
    link: RegisteredGenealogyLink,
    family?: {
      partnerLinkId: string;
      secondParentLink: RegisteredGenealogyLink;
    },
    siblingNotice?: {
      actorId: string;
      animalId: string;
      relativeAnimalId: string;
      sourceName: string;
      targetName: string;
    },
  ): Promise<{ link: RegisteredGenealogyLink; created: boolean }>;
  removeLink(
    animalId: string,
    relativeId: string,
    relationship: RegisteredRelationship,
  ): Promise<void>;
  listLinks(
    animalId: string,
    limit: number,
    after?: string,
    actor?: string,
  ): Promise<RegisteredGenealogyLinkView[]>;
  listArchivedLinks(
    periodId: string,
    limit: number,
    after?: string,
  ): Promise<RegisteredGenealogyLinkView[]>;
}

export function genealogySex(sex?: string | null): ManualRelativeSex | null {
  if (typeof sex !== 'string') return null;
  switch (sex.trim().toUpperCase()) {
    case 'MALE':
    case 'MACHO':
      return 'MALE';
    case 'FEMALE':
    case 'HEMBRA':
      return 'FEMALE';
    default:
      return null;
  }
}

export function registeredLink(
  animal: { id: string; sex: string },
  relative: { id: string; sex: string },
  relationship: RegisteredRelationship,
  createdAt: string,
): RegisteredGenealogyLink {
  const { leftId, rightId, kind } = registeredLinkIdentity(
    animal.id,
    relative.id,
    relationship,
  );

  if (kind !== 'PARENT') {
    return {
      _id: registeredLinkId(leftId, rightId, kind),
      leftId,
      rightId,
      kind,
      createdAt,
    };
  }

  const parent = relationship === 'CHILD' ? animal : relative;
  const sex = genealogySex(parent.sex);
  const knownRole =
    sex === 'MALE' ? 'FATHER' : sex === 'FEMALE' ? 'MOTHER' : undefined;
  const parentRole =
    relationship === 'FATHER' || relationship === 'MOTHER'
      ? relationship
      : knownRole;
  if (knownRole && knownRole !== parentRole)
    throw new InvalidArgumentError(
      'The parental relationship conflicts with the registered sex',
    );
  return {
    _id: registeredLinkId(leftId, rightId, kind),
    leftId,
    rightId,
    kind,
    ...(parentRole && { parentRole }),
    createdAt,
  };
}

export function registeredLinkIdentity(
  animalId: string,
  relativeId: string,
  relationship: RegisteredRelationship,
): Pick<RegisteredGenealogyLink, 'leftId' | 'rightId' | 'kind'> {
  if (animalId === relativeId)
    throw new InvalidArgumentError('An animal cannot be its own relative');
  if (relationship === 'PARTNER' || relationship === 'SIBLING') {
    const [leftId, rightId] = [animalId, relativeId].sort();
    return { leftId, rightId, kind: relationship };
  }
  return relationship === 'CHILD'
    ? { leftId: animalId, rightId: relativeId, kind: 'PARENT' }
    : { leftId: relativeId, rightId: animalId, kind: 'PARENT' };
}

export function registeredLinkId(
  leftId: string,
  rightId: string,
  kind: RegisteredGenealogyLink['kind'],
) {
  return uuidFromKey(
    `https://animalrecord.app/genealogy/registered/${kind}/${leftId}/${rightId}`,
    uuidFromKey.URL,
  );
}

export function registeredLinkView(
  animalId: string,
  link: Omit<RegisteredGenealogyLink, 'createdAt'> & { createdAt?: string },
  relative?: GenealogyAnimalSummary,
): RegisteredGenealogyLinkView {
  const fromLeft = link.leftId === animalId;
  return {
    id: link._id,
    relativeAnimalId: fromLeft ? link.rightId : link.leftId,
    relationship:
      link.kind === 'PARENT'
        ? fromLeft
          ? 'CHILD'
          : (link.parentRole ?? 'PARENT')
        : link.kind,
    ...(link.createdAt && { createdAt: link.createdAt }),
    ...(relative && {
      animal: genealogyAnimalSummary(relative),
    }),
  };
}
