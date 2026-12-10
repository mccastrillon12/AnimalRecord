import { Inject, Injectable } from '@nestjs/common';
import { validate as isUuid } from 'uuid';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  FAMILY_BRANCH_STORE,
  type FamilyBranchStore,
} from '../domain/family-branch';
import {
  MANUAL_RELATIVE_STORE,
  type ManualRelativeStore,
} from '../domain/manual-relative';
import {
  genealogyAnimalSummary,
  REGISTERED_GENEALOGY,
  type RegisteredGenealogyStore,
} from '../domain/registered-genealogy';
import { ManualRelativeDetails } from './manual-relative-details';

export const CONNECTED_GENEALOGY_SECTIONS = [
  'registered-links',
  'family-branches',
  'manual-relatives',
] as const;
type ConnectedSection = (typeof CONNECTED_GENEALOGY_SECTIONS)[number];

@Injectable()
export class ConnectedGenealogy {
  constructor(
    private readonly access: AnimalAccessPolicy,
    @Inject(REGISTERED_GENEALOGY)
    private readonly registered: RegisteredGenealogyStore,
    @Inject(FAMILY_BRANCH_STORE) private readonly branches: FamilyBranchStore,
    @Inject(MANUAL_RELATIVE_STORE)
    private readonly manual: ManualRelativeStore,
    private readonly details: ManualRelativeDetails,
  ) {}

  async list(
    actor: string,
    rootId: string,
    relativeId: string,
    query: {
      section: ConnectedSection;
      limit: number;
      cursor?: string;
      via?: string;
    },
  ) {
    const path = this.path(rootId, relativeId, query.via);
    const targetId = path[path.length - 1];
    await this.access.findOwnedAnimal(path[0], actor);
    await this.assertConnected(path, actor);
    const rows = await this.readSection(
      query.section,
      targetId,
      query.limit + 1,
      query.cursor,
      actor,
    );
    // Recheck the path and the viewer's ownership before returning a live page.
    const animal = await this.assertConnected(path, actor);
    await this.access.findOwnedAnimal(path[0], actor);
    const items = rows.slice(0, query.limit);
    return {
      rootAnimalId: path[0],
      animal,
      readOnly: true as const,
      section: query.section,
      items,
      ...(rows.length > query.limit && {
        nextCursor: items[items.length - 1].id,
      }),
    };
  }

  manualDetail(
    actor: string,
    rootId: string,
    targetId: string,
    manualId: string,
    familyBranchId: string,
    via?: string,
  ) {
    const path = this.path(rootId, targetId, via);
    return this.details.read(
      actor,
      path[path.length - 1],
      manualId,
      familyBranchId,
      async () => {
        await this.access.findOwnedAnimal(path[0], actor);
        await this.assertConnected(path, actor);
        await this.access.findOwnedAnimal(path[0], actor);
      },
    );
  }

  private path(rootId: string, relativeId: string, intermediate?: string) {
    const via = intermediate?.toLowerCase().split(',') ?? [];
    const path = [rootId.toLowerCase(), ...via, relativeId.toLowerCase()];
    if (
      via.length > 3 ||
      via.some((id) => !isUuid(id)) ||
      new Set(path).size !== path.length
    )
      throw new InvalidArgumentError(
        'Use up to three distinct intermediate animal IDs in via, without repeating the root or target',
      );
    return path;
  }

  private async assertConnected(path: readonly string[], actor: string) {
    const missing = () =>
      new ResourceNotFoundError('Connected genealogy was not found');
    for (let index = 1; index < path.length; index++) {
      if (
        !(await this.registered.hasConfirmedConnection(
          path[index - 1],
          path[index],
        ))
      ) {
        if (path.length !== 2) throw missing();
        const parents = await this.registered.connectedSiblingParents(
          path[0],
          path[1],
        );
        for (const parent of parents) {
          const through = parent.manual ? path : [path[0], parent.id, path[1]];
          const visible = await this.registered.findConnectedAnimalSummaries(
            through,
            actor,
          );
          const sibling = visible.find(({ id }) => id === path[1]);
          if (sibling && visible.length === through.length)
            return genealogyAnimalSummary(sibling);
        }
        throw missing();
      }
    }
    const animals = await this.registered.findConnectedAnimalSummaries(
      path,
      actor,
    );
    const target = animals.find(({ id }) => id === path[path.length - 1]);
    if (!target || animals.length !== path.length) throw missing();
    return genealogyAnimalSummary(target);
  }

  private async readSection(
    section: ConnectedSection,
    animalId: string,
    count: number,
    cursor?: string,
    actor?: string,
  ) {
    switch (section) {
      case 'registered-links':
        return this.registered.listLinks(animalId, count, cursor, actor);
      case 'family-branches': {
        const branches = await this.branches.list(
          animalId,
          count,
          cursor,
          actor,
        );
        return branches.map(
          ({ id, root, partner, children, revision, partnershipEnded }) => ({
            id,
            root,
            partner,
            children,
            revision,
            ...(partnershipEnded && { partnershipEnded }),
          }),
        );
      }
      case 'manual-relatives': {
        const relatives = await this.manual.list(animalId, count, cursor);
        return relatives.map(
          ({
            _id,
            anchorId,
            familyPartnerId,
            name,
            relationship,
            birthDate,
          }) => ({
            id: _id,
            anchorId,
            name,
            relationship,
            ...(birthDate && { birthDate }),
            ...(familyPartnerId && { familyPartnerId }),
          }),
        );
      }
    }
  }
}
