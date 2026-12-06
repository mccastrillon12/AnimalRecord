import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { validate as isUuid, v5 as uuidFromKey } from 'uuid';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../animal-transfer/application/animal-write-coordinator';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  FAMILY_BRANCH_STORE,
  type FamilyBranch,
  type FamilyBranchStore,
  type FamilyMember,
  type FamilyMemberInput,
} from '../domain/family-branch';
import {
  MANUAL_GENEALOGY_HISTORY,
  type ManualGenealogyHistoryStore,
} from '../domain/manual-genealogy-history';
import { registeredLink } from '../domain/registered-genealogy';
import { manualRelativeFields } from './animal-genealogy';

@Injectable()
export class AnimalFamilyBranches {
  constructor(
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
    @Inject(FAMILY_BRANCH_STORE) private readonly store: FamilyBranchStore,
    @Inject(MANUAL_GENEALOGY_HISTORY)
    private readonly history: ManualGenealogyHistoryStore,
  ) {}

  async list(actor: string, animalId: string, limit: number, cursor?: string) {
    await this.access.findOwnedAnimal(animalId, actor);
    const rows = await this.store.list(animalId, limit + 1, cursor);
    await this.access.findOwnedAnimal(animalId, actor);
    return this.page(rows, limit);
  }

  async historical(
    actor: string,
    periodId: string,
    limit: number,
    cursor?: string,
  ) {
    const cut = await this.history.findCut(actor, periodId);
    if (!cut)
      throw new ResourceNotFoundError('Genealogy history was not found');
    return {
      ...this.page(
        await this.store.listArchived(periodId, limit + 1, cursor),
        limit,
      ),
      animalId: cut.animalId,
      periodId,
      readOnly: true,
    };
  }

  create(
    actor: string,
    rootId: string,
    key: string,
    child?: FamilyMemberInput,
  ) {
    return this.mutate(actor, rootId, key, 'CREATE', child);
  }

  addChild(
    actor: string,
    rootId: string,
    key: string,
    branchId: string,
    child: FamilyMemberInput,
  ) {
    return this.mutate(actor, rootId, key, 'ADD_CHILD', child, branchId);
  }

  completePartner(
    actor: string,
    rootId: string,
    key: string,
    branchId: string,
    partner: FamilyMemberInput,
  ) {
    return this.mutate(
      actor,
      rootId,
      key,
      'COMPLETE_PARTNER',
      partner,
      branchId,
    );
  }

  private async mutate(
    actor: string,
    rootId: string,
    key: string,
    action: 'CREATE' | 'ADD_CHILD' | 'COMPLETE_PARTNER',
    input?: FamilyMemberInput,
    branchId?: string,
  ) {
    if (!isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const operationId = uuidFromKey(
      [
        'https://animalrecord.app/genealogy/family',
        rootId,
        actor,
        key.toLowerCase(),
      ].join('/'),
      uuidFromKey.URL,
    );
    const manualFields =
      input?.type === 'MANUAL'
        ? manualRelativeFields(rootId, {
            ...input.details,
            relationship: action === 'COMPLETE_PARTNER' ? 'PARTNER' : 'CHILD',
          })
        : undefined;
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([action, branchId, manualFields ?? input]))
      .digest('hex');
    await this.access.findOwnedAnimal(rootId, actor);
    const replayed = await this.store.replay(rootId, operationId, fingerprint);
    if (replayed) {
      await this.access.findOwnedAnimal(rootId, actor);
      return { branch: replayed, created: false };
    }
    const previous = branchId ? await this.store.find(rootId, branchId) : null;
    if (branchId && !previous)
      throw new ResourceNotFoundError('Family branch was not found');
    if (previous?.pendingPartner)
      throw new ConflictError(
        'The family branch is awaiting the proposed parent’s decision',
      );
    const selectedId =
      input?.type === 'REGISTERED' ? input.animalId : undefined;
    const partnerFilled = action === 'COMPLETE_PARTNER' && previous?.partner;
    const duplicate =
      selectedId &&
      (selectedId === rootId ||
        previous?.partner?.id === selectedId ||
        previous?.children.some((child) => child.id === selectedId));
    if (partnerFilled || duplicate) {
      const concurrent = await this.store.replay(
        rootId,
        operationId,
        fingerprint,
      );
      if (concurrent) {
        await this.access.findOwnedAnimal(rootId, actor);
        return { branch: concurrent, created: false };
      }
      throw new ConflictError(
        partnerFilled
          ? 'The partner slot is already filled; reload the family branch'
          : 'This animal is already in the family branch',
      );
    }
    if (previous?.partnershipEnded)
      throw new ConflictError('The family branch is closed to new children');
    const ids = new Set([rootId]);
    if (selectedId) ids.add(selectedId);
    for (const node of [previous?.partner, ...(previous?.children ?? [])])
      if (node?.type === 'REGISTERED') ids.add(node.id);
    const animalIds = [...ids];
    return this.writes.run(
      animalIds,
      actor,
      async () => {
        const animals = await this.access.findOwnedAnimals(animalIds, actor);
        const registered = (id: string): FamilyMember => {
          const animal = animals.get(id)!;
          return {
            id,
            type: 'REGISTERED',
            name: animal.name.value,
            code: animal.code.value,
            ...(animal.birthDate && { birthDate: animal.birthDate.value }),
          };
        };
        const at = new Date().toISOString();
        const manual = manualFields && {
          ...manualFields,
          _id: uuidFromKey('manual-relative', operationId),
          animalId: rootId,
          fingerprint,
          createdAt: at,
        };
        const member: FamilyMember | undefined = selectedId
          ? registered(selectedId)
          : manual && { id: manual._id, name: manual.name, type: 'MANUAL' };
        const branch: FamilyBranch = {
          id: branchId ?? uuidFromKey('branch', operationId),
          root: registered(rootId),
          partner:
            action === 'COMPLETE_PARTNER'
              ? member!
              : (previous?.partner ?? null),
          children: [
            ...(previous?.children ?? []),
            ...(member && action !== 'COMPLETE_PARTNER' ? [member] : []),
          ],
          revision: (previous?.revision ?? 0) + 1,
          ...(action === 'ADD_CHILD' &&
            previous?.confirmedPartnerRequestId && {
              confirmedPartnerRequestId: previous.confirmedPartnerRequestId,
            }),
        };
        const parents = [branch.root, branch.partner].filter(
          (node) => node?.type === 'REGISTERED',
        );
        const registeredLinks = branch.children
          .filter((child) => child.type === 'REGISTERED')
          .flatMap((child) =>
            parents
              .filter(
                (parent) =>
                  !child.parentIds || child.parentIds.includes(parent!.id),
              )
              .map((parent) =>
                registeredLink(
                  { id: parent!.id, sex: animals.get(parent!.id)!.sex.value },
                  { id: child.id, sex: animals.get(child.id)!.sex.value },
                  'CHILD',
                  at,
                ),
              ),
          );
        return this.store.apply({
          operationId,
          fingerprint,
          branch,
          previous,
          manual,
          registeredLinks,
        });
      },
      { kind: 'GENEALOGY_FAMILY_BRANCH' },
    );
  }

  private page(rows: FamilyBranch[], limit: number) {
    const items = rows.slice(0, limit);
    return {
      items,
      ...(rows.length > limit && { nextCursor: items[items.length - 1].id }),
    };
  }
}
