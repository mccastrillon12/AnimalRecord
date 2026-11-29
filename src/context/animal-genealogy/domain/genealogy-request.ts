import type { RegisteredRelationship } from './registered-genealogy';
import type { RegisteredGenealogyLink } from './registered-genealogy';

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
export type GenealogyParticipant = {
  animalId: string;
  code: string;
  name: string;
  ownerId: string;
  ownershipVersion: number;
};
export type GenealogyRequest = {
  _id: string;
  senderId: string;
  recipientId: string;
  source: GenealogyParticipant;
  target: GenealogyParticipant;
  relationship: RegisteredRelationship;
  link: RegisteredGenealogyLink;
  activeLinkId?: string;
  status: GenealogyStatus;
  createdAt: string;
  expiresAt: string;
  resolvedAt?: string;
  closureReason?: 'OWNER_CHANGED';
  inboundPushRevision?: number;
};
export type GenealogyRequestCursor = { at: string; id: string };
export type GenealogyOwnerStamp = Pick<
  GenealogyParticipant,
  'ownerId' | 'ownershipVersion'
>;

export function genealogyExpiresAt(createdAt: Date): string {
  return new Date(createdAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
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
  const stale = [row.source, row.target].some((animal) => {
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
    input: GenealogyRequestInput,
  ): Promise<{ row: GenealogyRequest; created: boolean }>;
  find(actorId: string, requestId: string): Promise<GenealogyRequest>;
  list(
    actorId: string,
    direction: GenealogyDirection,
    limit: number,
    after?: GenealogyRequestCursor,
  ): Promise<GenealogyRequest[]>;
  act(
    actorId: string,
    requestId: string,
    action: GenealogyAction,
  ): Promise<GenealogyRequest>;
  expireBatch(limit: number): Promise<void>;
}
