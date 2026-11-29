import { Inject, Injectable } from '@nestjs/common';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../animal-transfer/application/animal-write-coordinator';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  MANUAL_GENEALOGY_HISTORY,
  type ManualGenealogyHistoryStore,
} from '../domain/manual-genealogy-history';
import type { ManualRelationship } from '../domain/manual-relative';
import {
  REGISTERED_GENEALOGY,
  registeredLink,
  registeredLinkView,
  type RegisteredGenealogyStore,
  type RegisteredGenealogyLinkView,
} from '../domain/registered-genealogy';

@Injectable()
export class RegisteredGenealogy {
  constructor(
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
    @Inject(REGISTERED_GENEALOGY)
    private readonly store: RegisteredGenealogyStore,
    @Inject(MANUAL_GENEALOGY_HISTORY)
    private readonly history: ManualGenealogyHistoryStore,
  ) {}

  async lookup(actor: string, animalId: string, codeInput: string) {
    const code = codeInput.trim().toUpperCase();
    if (!/^AR-[A-Z][0-9]{3,20}$/.test(code))
      throw new InvalidArgumentError('Enter a complete AnimalRecord code');
    await this.access.findOwnedAnimal(animalId, actor);
    const match = await this.store.findAnimalByCode(code);
    if (!match || match.id === animalId)
      throw new ResourceNotFoundError(
        'No other animal matches this AnimalRecord code',
      );
    await this.access.findOwnedAnimal(animalId, actor);
    return {
      id: match.id,
      code: match.code,
      name: match.name,
      sameOwner: match.ownerId === actor,
    };
  }

  async add(
    actor: string,
    animalId: string,
    relativeId: string,
    relationship: ManualRelationship,
  ) {
    if (animalId === relativeId)
      throw new InvalidArgumentError('An animal cannot be its own relative');
    return this.writes.run(
      [animalId, relativeId],
      actor,
      async () => {
        const animals = await this.access.findOwnedAnimals(
          [animalId, relativeId],
          actor,
        );
        const animal = animals.get(animalId)!;
        const relative = animals.get(relativeId)!;
        const result = await this.store.saveLink(
          registeredLink(
            { id: animalId, sex: animal.sex.value },
            { id: relativeId, sex: relative.sex.value },
            relationship,
            new Date().toISOString(),
          ),
        );
        return {
          created: result.created,
          link: registeredLinkView(animalId, result.link, {
            id: relativeId,
            name: relative.name.value,
            code: relative.code.value,
          }),
        };
      },
      { kind: 'GENEALOGY_REGISTERED_LINK' },
    );
  }

  async list(actor: string, animalId: string, limit: number, cursor?: string) {
    await this.access.findOwnedAnimal(animalId, actor);
    const items = await this.store.listLinks(animalId, limit + 1, cursor);
    await this.access.findOwnedAnimal(animalId, actor);
    return this.page(animalId, limit, items);
  }

  async listHistorical(
    actor: string,
    periodId: string,
    limit: number,
    cursor?: string,
  ) {
    const cut = await this.history.findCut(actor, periodId);
    if (!cut)
      throw new ResourceNotFoundError('Genealogy history was not found');
    const items = await this.store.listArchivedLinks(
      periodId,
      limit + 1,
      cursor,
    );
    return {
      ...this.page(cut.animalId, limit, items),
      periodId,
      capturedAt: cut.capturedAt,
      readOnly: true,
    };
  }

  private page(
    animalId: string,
    limit: number,
    rows: RegisteredGenealogyLinkView[],
  ) {
    const items = rows.slice(0, limit);
    return {
      animalId,
      items,
      ...(rows.length > limit && { nextCursor: items[items.length - 1].id }),
    };
  }
}
