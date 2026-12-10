import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { ForbiddenError } from '../../shared/domain/errors/ForbiddenError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  familyChildParentIds,
  openPartnerSlot,
  type FamilyBranch,
  type FamilyMember,
} from './family-branch';
import { registeredLinkId } from './registered-genealogy';

export const FAMILY_REMOVALS = ['PARTNER', 'PARENT', 'CHILD'] as const;
export type FamilyRemoval = (typeof FAMILY_REMOVALS)[number];
export type FamilyRemovalCommand = {
  animalId: string;
  branchId: string;
  memberId: string;
  relationship: FamilyRemoval;
  operationId: string;
  fingerprint: string;
};

export function planFamilyRemoval(
  branch: FamilyBranch,
  { animalId, memberId, relationship }: FamilyRemovalCommand,
) {
  const { root, partner } = branch;
  const pair = [root, ...(partner ? [partner] : [])];
  const priorParents = (child: FamilyMember) =>
    familyChildParentIds(branch, child);
  const actingChild = branch.children.find(
    (child) => child.type === 'REGISTERED' && child.id === animalId,
  );
  const selectedChild = branch.children.find(({ id }) => id === memberId);
  const pairMember = pair.find(({ id }) => id === memberId);
  if (relationship === 'CHILD') {
    if (!selectedChild)
      throw new ResourceNotFoundError('The child was not found in this branch');
    if (
      !pair.some(({ id }) => id === animalId) ||
      !priorParents(selectedChild).includes(animalId)
    )
      throw new ForbiddenError('Only a confirmed parent can remove this child');
  } else if (relationship === 'PARENT') {
    if (!actingChild || !priorParents(actingChild).includes(memberId))
      throw new ResourceNotFoundError(
        'The parent was not found for this child',
      );
  } else {
    if (!partner || !pairMember)
      throw new ResourceNotFoundError(
        'The partner was not found in this branch',
      );
    if (animalId === memberId || !pair.some(({ id }) => id === animalId))
      throw new ForbiddenError(
        'Only the other animal in the pair can remove this partner',
      );
  }

  if (branch.pendingPartner)
    throw new ConflictError(
      'Resolve the pending partner request before removing family links',
    );

  const splitPair =
    !!partner &&
    !!pairMember &&
    (relationship === 'PARTNER' ||
      (relationship === 'PARENT' &&
        !!actingChild &&
        pair.every(({ id }) => priorParents(actingChild).includes(id))));
  const retained = splitPair && memberId === root.id ? partner : root;
  if (retained.type !== 'REGISTERED' && relationship === 'PARTNER')
    throw new ConflictError(
      'The remaining family branch needs a registered root',
    );
  const remainingRoot =
    retained.type === 'MANUAL' && retained.id !== root.id
      ? { ...retained, treeAnimalId: retained.treeAnimalId ?? root.id }
      : retained;

  const affected = new Set([animalId]);
  const linkIds = new Set<string>();
  let pairLinkId: string | undefined;
  if (splitPair) {
    for (const { id, type } of pair)
      if (type === 'REGISTERED') affected.add(id);
    if (partner.type === 'REGISTERED') {
      const [left, right] = [root.id, partner.id].sort();
      pairLinkId = registeredLinkId(left, right, 'PARTNER');
      linkIds.add(pairLinkId);
    }
  }

  const retired = [
    relationship === 'CHILD'
      ? selectedChild
      : splitPair && relationship === 'PARTNER'
        ? pairMember
        : undefined,
  ].filter((member): member is FamilyMember => member?.type === 'MANUAL');
  const detachedManualPartner =
    relationship === 'PARENT' && splitPair && partner.type === 'MANUAL'
      ? partner
      : undefined;
  const manualIds = new Set(
    [root, partner, ...branch.children]
      .filter((member) => member?.type === 'MANUAL')
      .map((member) => member!.id),
  );
  const changedManualChildren: { child: FamilyMember; parentIds: string[] }[] =
    [];
  const children = branch.children.flatMap((child) => {
    const parents = priorParents(child);
    const removeChild = relationship === 'CHILD' && child.id === memberId;
    const removeParent =
      (relationship === 'PARENT' &&
        (child.id === animalId ||
          (splitPair && pair.every(({ id }) => parents.includes(id))))) ||
      (relationship === 'PARTNER' &&
        (pairMember?.type === 'MANUAL' || parents.includes(remainingRoot.id)));
    const remaining = removeChild
      ? child.type === 'MANUAL'
        ? []
        : parents.filter((id) => !pair.some((parent) => parent.id === id))
      : parents.filter((id) => !removeParent || id !== memberId);
    if (remaining.length !== parents.length) {
      for (const id of parents) {
        if (manualIds.has(id) || (removeChild && remaining.includes(id)))
          continue;
        affected.add(id);
        if (child.type === 'REGISTERED' && !remaining.includes(id))
          linkIds.add(registeredLinkId(id, child.id, 'PARENT'));
      }
      if (child.type === 'REGISTERED') affected.add(child.id);
      else if (!removeChild) {
        if (!remaining.length)
          throw new ConflictError(
            'The removal would leave a different manual child without a parent',
          );
        changedManualChildren.push({ child, parentIds: remaining });
      }
    }
    if (
      removeChild ||
      (!remaining.length && remaining.length !== parents.length)
    )
      return [];
    return [
      {
        ...child,
        parentIds: remaining,
        ...(child.type === 'MANUAL' &&
          root.id !== remainingRoot.id && {
            treeAnimalId: child.treeAnimalId ?? root.id,
          }),
      },
    ];
  });

  const manualOrigins = new Set(
    [
      ...retired,
      ...(detachedManualPartner ? [detachedManualPartner] : []),
      ...changedManualChildren.map(({ child }) => child),
    ].map((member) => member.treeAnimalId ?? root.id),
  );
  return {
    branch: {
      ...(splitPair ? openPartnerSlot(branch) : branch),
      root: remainingRoot,
      children,
      revision: branch.revision + 1,
    },
    affected: [...affected],
    manualOrigins: [...manualOrigins],
    linkIds: [...linkIds],
    pairLinkId,
    retired,
    detachedManualPartner,
    changedManualChildren,
  };
}
