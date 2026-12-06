import { v5 as uuidFromKey } from 'uuid';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { MANUAL_RELATIONSHIPS } from './manual-relative';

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
};

export type GenealogyAnimalSummary = Pick<
  GenealogyAnimal,
  'id' | 'name' | 'code'
>;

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
  createdAt: string;
  animal?: GenealogyAnimalSummary;
};

export interface RegisteredGenealogyStore {
  findAnimalByCode(code: string): Promise<GenealogyAnimal | null>;
  findConnectedAnimalSummaries(
    ids: readonly string[],
    actor: string,
  ): Promise<GenealogyAnimalSummary[]>;
  hasConfirmedConnection(
    animalId: string,
    relativeId: string,
  ): Promise<boolean>;
  hasConfirmedPartnerPair(
    animalId: string,
    partnerId: string,
  ): Promise<boolean>;
  findAnimalsByCodePrefix(
    prefix: string,
    excludeAnimalId: string,
    limit: number,
  ): Promise<GenealogyAnimal[]>;
  saveLink(
    link: RegisteredGenealogyLink,
    family?: {
      partnerLinkId: string;
      secondParentLink: RegisteredGenealogyLink;
    },
  ): Promise<{ link: RegisteredGenealogyLink; created: boolean }>;
  listLinks(
    animalId: string,
    limit: number,
    after?: string,
  ): Promise<RegisteredGenealogyLinkView[]>;
  listArchivedLinks(
    periodId: string,
    limit: number,
    after?: string,
  ): Promise<RegisteredGenealogyLinkView[]>;
}

function parentSex(sex: string) {
  switch (sex.trim().toUpperCase()) {
    case 'MALE':
    case 'MACHO':
      return 'FATHER';
    case 'FEMALE':
    case 'HEMBRA':
      return 'MOTHER';
  }
}

export function registeredLink(
  animal: { id: string; sex: string },
  relative: { id: string; sex: string },
  relationship: RegisteredRelationship,
  createdAt: string,
): RegisteredGenealogyLink {
  if (animal.id === relative.id)
    throw new InvalidArgumentError('An animal cannot be its own relative');

  if (relationship === 'PARTNER' || relationship === 'SIBLING') {
    const [leftId, rightId] = [animal.id, relative.id].sort();
    return {
      _id: registeredLinkId(leftId, rightId, relationship),
      leftId,
      rightId,
      kind: relationship,
      createdAt,
    };
  }

  const parent = relationship === 'CHILD' ? animal : relative;
  const child = relationship === 'CHILD' ? relative : animal;
  const knownRole = parentSex(parent.sex);
  const parentRole =
    relationship === 'CHILD' || relationship === 'PARENT'
      ? knownRole
      : relationship;
  if (knownRole && knownRole !== parentRole)
    throw new InvalidArgumentError(
      'The parental relationship conflicts with the registered sex',
    );
  return {
    _id: registeredLinkId(parent.id, child.id, 'PARENT'),
    leftId: parent.id,
    rightId: child.id,
    kind: 'PARENT',
    ...(parentRole && { parentRole }),
    createdAt,
  };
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
  link: RegisteredGenealogyLink,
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
    createdAt: link.createdAt,
    ...(relative && {
      animal: { id: relative.id, name: relative.name, code: relative.code },
    }),
  };
}
