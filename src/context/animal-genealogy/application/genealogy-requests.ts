import { Inject, Injectable } from '@nestjs/common';
import { validate as isUuid, v5 as uuidFromKey } from 'uuid';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import {
  GENEALOGY_REQUESTS,
  genealogyApprovals,
  genealogyOutcome,
  replacementChildRequestId,
  type GenealogyAction,
  type GenealogyDirection,
  type GenealogyParticipant,
  type GenealogyRequest,
  type GenealogyRequestInput,
  type GenealogyRequestFilter,
  type FamilyChildRequestInput,
  type FirstParentRequestInput,
  type FamilyPartnerRequestInput,
  type GenealogyRequestCommand,
  type GenealogyRequestStore,
} from '../domain/genealogy-request';

const cursorFor = (
  actorId: string,
  direction: GenealogyDirection,
  at: string,
  id: string,
  filter?: GenealogyRequestFilter,
) =>
  Buffer.from(
    JSON.stringify([
      actorId,
      direction,
      at,
      id,
      ...(filter?.familyBranchId || filter?.status
        ? [filter.familyBranchId ?? null, filter.status ?? null]
        : []),
    ]),
  ).toString('base64url');

function cursorFrom(
  actorId: string,
  direction: GenealogyDirection,
  cursor?: string,
  filter?: GenealogyRequestFilter,
) {
  if (!cursor) return;
  try {
    const fields: unknown = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    );
    if (Array.isArray(fields)) {
      const [, , at, id] = fields as unknown[];
      if (
        typeof at === 'string' &&
        typeof id === 'string' &&
        Number.isFinite(Date.parse(at)) &&
        new Date(at).toISOString() === at &&
        isUuid(id) &&
        cursor === cursorFor(actorId, direction, at, id, filter)
      )
        return { at, id };
    }
  } catch {
    // Invalid encoding and invalid cursor fields share the same response.
  }
  throw new InvalidArgumentError('Invalid genealogy request cursor');
}

function animalPreview({ animalId, name, code }: GenealogyParticipant) {
  return { animalId, name, code };
}

function view(actorId: string, row: GenealogyRequest) {
  const approvals = genealogyApprovals(row);
  const viewerApproval = approvals?.find(({ ownerId }) => ownerId === actorId);
  const progress = approvals && {
    required: approvals.length,
    accepted: approvals.filter(({ decision }) => decision === 'ACCEPT').length,
    canDecide:
      row.status === 'PENDING' && !!viewerApproval && !viewerApproval.decision,
    ...(viewerApproval?.decision && {
      viewerDecision: viewerApproval.decision,
    }),
  };
  return {
    id: row._id,
    direction:
      row.senderId === actorId ? ('OUTGOING' as const) : ('INCOMING' as const),
    source: animalPreview(row.source),
    target: row.familyPartner?.manualCandidate
      ? {
          animalId: row.familyPartner.manualCandidate.id,
          name: row.familyPartner.manualCandidate.name,
        }
      : animalPreview(row.target),
    relationship: row.relationship,
    status: row.status,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    ...(row.resolvedAt && { resolvedAt: row.resolvedAt }),
    ...(row.closureReason && { closureReason: row.closureReason }),
    ...(row.status === 'ACCEPTED' && row.link && { linkId: row.link._id }),
    ...(row.familyChild && {
      familyChild: {
        familyBranchId: row.familyChild.branchId,
        child: row.familyChild.member,
        ...(row.familyChild.initiatedByChild && { initiatedByChild: true }),
        ...(row.familyChild.partner !== undefined && {
          partner: row.familyChild.partner,
        }),
        ...(progress && { approvals: progress }),
        ...(row.familyChild.partnerRequestId && {
          partnerRequestId: row.familyChild.partnerRequestId,
        }),
      },
    }),
    ...(row.familyPartner && {
      familyPartner: {
        familyBranchId: row.familyPartner.branchId,
        children: row.familyPartner.children,
        ...(row.familyPartner.manualCandidate && {
          candidate: row.familyPartner.manualCandidate,
        }),
        ...(row.familyPartner.process && {
          process: row.familyPartner.process,
        }),
        ...(row.familyPartner.processId && {
          processId: row.familyPartner.processId,
        }),
        ...(row.familyPartner.initiatorAnimalId && {
          initiatorAnimalId: row.familyPartner.initiatorAnimalId,
          approvals: progress,
        }),
        ...(row.familyPartner.inviteChildrenSeparately && {
          inviteChildrenSeparately: true,
          ...(row.status === 'ACCEPTED' && {
            childRequestIds: row.familyPartner.children.map(({ id }) =>
              replacementChildRequestId(row._id, id),
            ),
          }),
        }),
      },
    }),
  };
}

@Injectable()
export class GenealogyRequests {
  constructor(
    @Inject(GENEALOGY_REQUESTS) private readonly store: GenealogyRequestStore,
  ) {}

  async create(actorId: string, key: string, input: GenealogyRequestInput) {
    if (input.animalId === input.relativeAnimalId)
      throw new InvalidArgumentError('An animal cannot be its own relative');
    return this.send(actorId, key, input);
  }

  createFirstParent(
    actorId: string,
    key: string,
    input: FirstParentRequestInput,
  ) {
    if (input.animalId === input.parentAnimalId)
      throw new InvalidArgumentError('An animal cannot be its own parent');
    return this.send(actorId, key, input);
  }

  createFamilyChild(
    actorId: string,
    key: string,
    input: FamilyChildRequestInput,
  ) {
    if (input.familyBranchId && input.partnerAnimalId)
      throw new InvalidArgumentError(
        'Provide either familyBranchId or partnerAnimalId',
      );
    if (input.partnerAnimalId === input.animalId)
      throw new InvalidArgumentError('An animal cannot be its own partner');
    if (
      input.associateConfirmed &&
      (input.linkExistingChild ||
        input.partnerAnimalId ||
        input.child.type !== 'REGISTERED')
    )
      throw new InvalidArgumentError(
        'Provide an already confirmed registered child',
      );
    if (
      input.linkExistingChild &&
      (!input.familyBranchId || input.child.type !== 'REGISTERED')
    )
      throw new InvalidArgumentError(
        'Provide a branch and an existing registered child',
      );
    return this.send(actorId, key, input);
  }

  createFamilyPartner(
    actorId: string,
    key: string,
    input: FamilyPartnerRequestInput,
  ) {
    if (
      Boolean(input.familyBranchId) === Boolean(input.rootAnimalId) ||
      (input.rootAnimalId && !input.childAnimalId)
    )
      throw new InvalidArgumentError(
        'Provide the family branch or its root and confirmed child',
      );
    if (input.manualChildId && input.childAnimalId)
      throw new InvalidArgumentError(
        'Choose either a registered child or a manual child',
      );
    if (
      (input.childAnimalId || input.manualChildId) &&
      input.inviteChildrenSeparately
    )
      throw new InvalidArgumentError(
        'Choose either a selected child or separate invitations',
      );
    if (!input.childAnimalId && input.animalId === input.candidateAnimalId)
      throw new InvalidArgumentError('An animal cannot be its own partner');
    return this.send(actorId, key, input);
  }

  private async send(
    actorId: string,
    key: string,
    input: GenealogyRequestCommand,
  ) {
    if (!isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const requestId = uuidFromKey(
      `https://animalrecord.app/genealogy/requests/${actorId}/${key.toLowerCase()}`,
      uuidFromKey.URL,
    );
    const { row, created } = await this.store.create(actorId, requestId, input);
    return { request: view(actorId, row), created };
  }

  async detail(actorId: string, requestId: string) {
    const row = await this.store.find(actorId, requestId);
    return {
      ...view(actorId, row),
      senderName: row.senderName,
      responderName:
        row.status === 'CANCELLED' || row.status === 'EXPIRED'
          ? null
          : (row.responderName ?? null),
    };
  }

  async list(
    actorId: string,
    direction: GenealogyDirection,
    limit: number,
    cursor?: string,
    filter?: GenealogyRequestFilter,
  ) {
    const after = cursorFrom(actorId, direction, cursor, filter);
    const rows = await this.store.list(
      actorId,
      direction,
      limit + 1,
      after,
      filter,
    );
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page
        .filter((row) => !filter?.status || row.status === filter.status)
        .map((row) => view(actorId, row)),
      ...(rows.length > limit && {
        nextCursor: cursorFor(
          actorId,
          direction,
          last.createdAt,
          last._id,
          filter,
        ),
      }),
    };
  }

  async act(actorId: string, requestId: string, action: GenealogyAction) {
    const row = await this.store.act(actorId, requestId, action);
    if (row.status === 'EXPIRED')
      throw new ConflictError('The genealogy request has expired');
    if (row.closureReason === 'OWNER_CHANGED')
      throw new ConflictError('The owner of an animal has changed');
    if (row.closureReason === 'BRANCH_CHANGED')
      throw new ConflictError('The family branch has changed');
    const acceptedWhilePending =
      action === 'ACCEPT' &&
      row.status === 'PENDING' &&
      genealogyApprovals(row)?.some(
        ({ ownerId, decision }) => ownerId === actorId && decision === 'ACCEPT',
      );
    if (row.status !== genealogyOutcome[action] && !acceptedWhilePending)
      throw new ConflictError('The genealogy request was already resolved');
    return view(actorId, row);
  }

  expireBatch() {
    return this.store.expireBatch(100);
  }
}
