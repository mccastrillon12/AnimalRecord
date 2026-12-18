import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { validate as isUuid, v5 as uuidFromKey } from 'uuid';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { animalLifeStatus } from '../../animal/domain/animal-life-status';
import { AnimalWriteCoordinator } from '../../animal-transfer/application/animal-write-coordinator';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { ForbiddenError } from '../../shared/domain/errors/ForbiddenError';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  FAMILY_BRANCH_STORE,
  familyBranchView,
  familyChildParentIds,
  type FamilyBranch,
  type FamilyBranchStore,
  type FamilyMember,
  type FamilyMemberInput,
} from '../domain/family-branch';
import {
  MANUAL_GENEALOGY_HISTORY,
  type ManualGenealogyHistoryStore,
} from '../domain/manual-genealogy-history';
import {
  GENEALOGY_REQUESTS,
  type FamilyParentRequests,
} from '../domain/genealogy-request';
import { registeredLink } from '../domain/registered-genealogy';
import { manualRelativeFields } from './animal-genealogy';
import { manualBirthView } from '../domain/manual-relative';
import type { FamilyRemoval } from '../domain/family-removal';

function branchOperationId(actor: string, animalId: string, key: string) {
  if (!isUuid(key))
    throw new InvalidArgumentError('Idempotency-Key must be a UUID');
  return uuidFromKey(
    [
      'https://animalrecord.app/genealogy/family',
      animalId,
      actor,
      key.toLowerCase(),
    ].join('/'),
    uuidFromKey.URL,
  );
}

@Injectable()
export class AnimalFamilyBranches {
  constructor(
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
    @Inject(FAMILY_BRANCH_STORE) private readonly store: FamilyBranchStore,
    @Inject(MANUAL_GENEALOGY_HISTORY)
    private readonly history: ManualGenealogyHistoryStore,
    @Inject(GENEALOGY_REQUESTS)
    private readonly parentRequests: FamilyParentRequests,
  ) {}

  async list(actor: string, animalId: string, limit: number, cursor?: string) {
    await this.access.findOwnedAnimal(animalId, actor);
    const rows = await this.store.list(animalId, limit + 1, cursor, actor);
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

  removeMember(
    actor: string,
    animalId: string,
    branchId: string,
    memberId: string,
    relationship: FamilyRemoval,
    key: string,
  ) {
    const operationId = branchOperationId(actor, animalId, key);
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify(['REMOVE_MEMBER', branchId, memberId, relationship]),
      )
      .digest('hex');
    return this.writes.run(
      [animalId],
      actor,
      () =>
        this.parentRequests.removeFamilyMember(actor, {
          animalId,
          branchId,
          memberId,
          relationship,
          operationId,
          fingerprint,
        }),
      { kind: 'GENEALOGY_REGISTERED_UNLINK' },
    );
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
    animalId: string,
    key: string,
    branchId: string,
    partner: FamilyMemberInput,
    childAnimalId?: string,
  ) {
    if (childAnimalId) {
      if (partner.type !== 'MANUAL')
        throw new InvalidArgumentError(
          'A selected child requires a manual second parent',
        );
      return this.completeManualParent(
        actor,
        animalId,
        key,
        branchId,
        childAnimalId,
        partner.details,
      );
    }
    return this.mutate(
      actor,
      animalId,
      key,
      'COMPLETE_PARTNER',
      partner,
      branchId,
    );
  }

  private async completeManualParent(
    actor: string,
    animalId: string,
    key: string,
    branchId: string,
    childId: string,
    details: Extract<FamilyMemberInput, { type: 'MANUAL' }>['details'],
  ) {
    const operationId = branchOperationId(actor, animalId, key);
    const profile = manualRelativeFields(animalId, {
      ...details,
      relationship: 'PARTNER',
    });
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify(['COMPLETE_MANUAL_PARENT', branchId, childId, profile]),
      )
      .digest('hex');
    await this.access.findOwnedAnimal(animalId, actor);
    const replayed = await this.store.replay(
      animalId,
      operationId,
      fingerprint,
    );
    if (replayed) {
      await this.access.findOwnedAnimal(animalId, actor);
      return { branch: replayed, created: false };
    }
    const previous = await this.store.findReadable(animalId, branchId);
    if (!previous || ![previous.root.id, childId].includes(animalId))
      throw new ResourceNotFoundError('Family branch was not found');
    if (previous.root.type === 'MANUAL')
      throw new ConflictError(
        'Adding a parent requires a registered branch root',
      );
    if (previous.partner || previous.pendingPartner) {
      const concurrent = await this.store.replay(
        animalId,
        operationId,
        fingerprint,
      );
      if (concurrent) {
        await this.access.findOwnedAnimal(animalId, actor);
        return { branch: concurrent, created: false };
      }
      throw new ConflictError('The partner slot is already filled or pending');
    }
    const child = previous.children.find(({ id }) => id === childId);
    if (child?.type !== 'REGISTERED')
      throw new ResourceNotFoundError(
        'The registered child was not found in this branch',
      );
    const parents = familyChildParentIds(previous, child);
    if (parents.length !== 1 || parents[0] !== previous.root.id)
      throw new ConflictError(
        'The child must have the branch root as its only confirmed parent',
      );
    const manual = {
      ...profile,
      anchorId: previous.root.id,
      _id: uuidFromKey('manual-relative', operationId),
      animalId,
      createdByUserId: actor,
      fingerprint,
      createdAt: new Date().toISOString(),
    };
    const partner: FamilyMember = {
      id: manual._id,
      type: 'MANUAL',
      name: manual.name,
      ...manualBirthView(manual),
      ...(animalId !== previous.root.id && { treeAnimalId: animalId }),
    };
    return this.writes.run(
      [animalId],
      actor,
      () =>
        this.parentRequests.applyManualParent(
          actor,
          {
            operationId,
            operationAnimalId: animalId,
            fingerprint,
            previous,
            branch: {
              ...previous,
              partner,
              partnerEpoch: operationId,
              revision: previous.revision + 1,
              children: previous.children.map((member) => {
                const confirmed = familyChildParentIds(previous, member);
                return {
                  ...member,
                  parentIds:
                    confirmed.length === 1 && confirmed[0] === previous.root.id
                      ? [...confirmed, partner.id]
                      : confirmed,
                };
              }),
            },
            manual,
            registeredLinks: [],
          },
          childId,
        ),
      { kind: 'GENEALOGY_FAMILY_BRANCH' },
    );
  }

  repairManualChild(
    actor: string,
    animalId: string,
    branchId: string,
    childId: string,
    key: string,
  ) {
    if (!isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const requestId = uuidFromKey(
      `https://animalrecord.app/genealogy/manual-parent/${actor}/${animalId}/${branchId}/${childId}/${key.toLowerCase()}`,
      uuidFromKey.URL,
    );
    return this.parentRequests.repairManualChild(
      actor,
      animalId,
      branchId,
      childId,
      requestId,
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
    const operationId = branchOperationId(actor, rootId, key);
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
    if (
      previous?.pendingPartner &&
      (action !== 'ADD_CHILD' || !previous.pendingPartner.allowsChildWrites)
    )
      throw new ConflictError(
        'The family branch is awaiting the proposed parent’s decision',
      );
    const branchRootId = previous?.root.id ?? rootId;
    const selectedId =
      input?.type === 'REGISTERED' ? input.animalId : undefined;
    const partnerFilled = action === 'COMPLETE_PARTNER' && previous?.partner;
    const duplicate =
      selectedId &&
      (selectedId === branchRootId ||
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
    const ids = new Set([rootId, branchRootId]);
    if (selectedId) ids.add(selectedId);
    if (previous?.partner?.type === 'REGISTERED') ids.add(previous.partner.id);
    const eligible = new Set<string>();
    const externalChildren: string[] = [];
    if (action === 'COMPLETE_PARTNER' && previous) {
      for (const child of previous.children) {
        const parents = familyChildParentIds(previous, child);
        if (parents.length !== 1 || parents[0] !== rootId) continue;
        if (child.type === 'REGISTERED') {
          try {
            await this.access.findOwnedAnimal(child.id, actor);
          } catch (error) {
            if (error instanceof ForbiddenError) {
              externalChildren.push(child.id);
              continue;
            }
            if (error instanceof ResourceNotFoundError) continue;
            throw error;
          }
          ids.add(child.id);
        } else if (child.treeAnimalId && child.treeAnimalId !== rootId) {
          continue;
        }
        eligible.add(child.id);
      }
    }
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
            ...animalLifeStatus(animal),
          };
        };
        const at = new Date().toISOString();
        const manual = manualFields && {
          ...manualFields,
          ...(action === 'ADD_CHILD' &&
            previous?.partner && {
              familyPartnerId:
                rootId === branchRootId ? previous.partner.id : branchRootId,
            }),
          _id: uuidFromKey('manual-relative', operationId),
          animalId: rootId,
          createdByUserId: actor,
          fingerprint,
          createdAt: at,
        };
        const member: FamilyMember | undefined = selectedId
          ? registered(selectedId)
          : manual && {
              id: manual._id,
              name: manual.name,
              type: 'MANUAL',
              ...manualBirthView(manual),
              ...(rootId !== branchRootId && { treeAnimalId: rootId }),
            };
        const partner =
          action === 'COMPLETE_PARTNER' ? member! : (previous?.partner ?? null);
        const partnerConfirmedAt =
          action === 'COMPLETE_PARTNER' ? at : previous?.partnerConfirmedAt;
        const branch: FamilyBranch = {
          id: branchId ?? uuidFromKey('branch', operationId),
          root: registered(branchRootId),
          partner,
          children: [
            ...(previous?.children.map((child) => {
              if (action !== 'COMPLETE_PARTNER') return child;
              const parentIds = familyChildParentIds(previous, child);
              return {
                ...child,
                parentIds: eligible.has(child.id)
                  ? [...parentIds, member!.id]
                  : parentIds,
              };
            }) ?? []),
            ...(member && action !== 'COMPLETE_PARTNER'
              ? [
                  {
                    ...member,
                    parentIds: [branchRootId, ...(partner ? [partner.id] : [])],
                  },
                ]
              : []),
          ],
          revision: (previous?.revision ?? 0) + 1,
          ...((action === 'COMPLETE_PARTNER' || previous?.partnerEpoch) && {
            partnerEpoch:
              action === 'COMPLETE_PARTNER'
                ? operationId
                : previous?.partnerEpoch,
          }),
          ...(partner?.type === 'REGISTERED' &&
            partnerConfirmedAt && { partnerConfirmedAt }),
          ...(previous?.pendingPartner && {
            pendingPartner: previous.pendingPartner,
          }),
          ...(action === 'ADD_CHILD' &&
            previous?.confirmedPartnerRequestId && {
              confirmedPartnerRequestId: previous.confirmedPartnerRequestId,
            }),
        };
        const registeredLinks =
          action === 'COMPLETE_PARTNER' && member?.type === 'REGISTERED'
            ? branch.children
                .filter(
                  (child) =>
                    child.type === 'REGISTERED' && eligible.has(child.id),
                )
                .map((child) =>
                  registeredLink(
                    { id: member.id, sex: animals.get(member.id)!.sex.value },
                    { id: child.id, sex: '' },
                    'CHILD',
                    at,
                  ),
                )
            : action !== 'COMPLETE_PARTNER' && member?.type === 'REGISTERED'
              ? [branch.root, branch.partner].flatMap((parent) =>
                  parent?.type === 'REGISTERED'
                    ? [
                        registeredLink(
                          {
                            id: parent.id,
                            sex: animals.get(parent.id)!.sex.value,
                          },
                          { id: member.id, sex: '' },
                          'CHILD',
                          at,
                        ),
                      ]
                    : [],
                )
              : [];
        const change = {
          operationId,
          operationAnimalId: rootId,
          fingerprint,
          branch,
          previous,
          manual,
          registeredLinks,
        };
        if (externalChildren.length)
          return this.parentRequests.applyCompletion(
            actor,
            change,
            externalChildren,
          );
        return this.store.apply(change);
      },
      { kind: 'GENEALOGY_FAMILY_BRANCH' },
    );
  }

  private page(rows: FamilyBranch[], limit: number) {
    const items = rows.slice(0, limit);
    return {
      items: items.map(familyBranchView),
      ...(rows.length > limit && { nextCursor: items[items.length - 1].id }),
    };
  }
}
