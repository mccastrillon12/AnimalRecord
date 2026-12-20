import { Inject, Injectable } from '@nestjs/common';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { canonicalAnimalSpecies } from '../../animal/domain/animalSpecies';
import {
  animalBirthCivilDate,
  animalLifeStatus,
} from '../../animal/domain/animal-life-status';
import {
  animalProfilePictureKey,
  type AnimalMediaDownloadStorage,
} from '../../animal-media/domain/animal-media-download-storage';
import { AnimalWriteCoordinator } from '../../animal-transfer/application/animal-write-coordinator';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  MANUAL_GENEALOGY_HISTORY,
  type ManualGenealogyHistoryStore,
} from '../domain/manual-genealogy-history';
import {
  genealogyAnimalSummary,
  genealogyApproximateAge,
  REGISTERED_GENEALOGY,
  registeredLink,
  registeredLinkView,
  type GenealogyAnimal,
  type GenealogyOwnerPreview,
  type RegisteredGenealogyStore,
  type RegisteredGenealogyLinkView,
  type RegisteredRelationship,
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
    @Inject('IStorageService')
    private readonly photoStorage: AnimalMediaDownloadStorage,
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
    const owners = await this.store.findOwnerPreviews([match.ownerId]);
    const preview = await this.preview(actor, match, owners.get(match.ownerId));
    await this.access.findOwnedAnimal(animalId, actor);
    return preview;
  }

  async search(actor: string, animalId: string, prefixInput: string) {
    const prefix = prefixInput.trim().toUpperCase();
    if (!/^AR-[A-Z][0-9]{0,20}$/.test(prefix))
      throw new InvalidArgumentError(
        'Enter an AnimalRecord code prefix starting with AR- and a species letter',
      );
    await this.access.findOwnedAnimal(animalId, actor);
    const matches = await this.store.findAnimalsByCodePrefix(prefix, animalId);
    const owners = await this.store.findOwnerPreviews(
      matches.map(({ ownerId }) => ownerId),
    );
    const items: Awaited<ReturnType<RegisteredGenealogy['preview']>>[] = [];
    const batchSize = 50;
    for (let offset = 0; offset < matches.length; offset += batchSize) {
      const batch = await Promise.all(
        matches
          .slice(offset, offset + batchSize)
          .map((match) =>
            this.preview(actor, match, owners.get(match.ownerId)),
          ),
      );
      items.push(...batch);
    }
    await this.access.findOwnedAnimal(animalId, actor);
    return { items };
  }

  private async preview(
    actor: string,
    animal: GenealogyAnimal,
    owner?: GenealogyOwnerPreview,
  ) {
    const birthDate = animal.unknownBirthDate
      ? undefined
      : animalBirthCivilDate(animal.birthDate);
    const preview = {
      ...genealogyAnimalSummary({
        ...animal,
        birthDate,
        sex: animal.sex ?? null,
      }),
      ...animalLifeStatus(animal),
      ...genealogyApproximateAge({ ...animal, birthDate }),
      species: canonicalAnimalSpecies(animal.species),
      sameOwner: animal.ownerId === actor,
      ...owner,
    };
    try {
      const key = animalProfilePictureKey(
        this.photoStorage,
        animal.ownerId,
        animal.id,
        animal.profilePictureUrl,
      );
      if (key) {
        const { downloadUrl } =
          await this.photoStorage.signAnimalMediaDownload(key);
        return { ...preview, profilePictureUrl: downloadUrl };
      }
    } catch {
      // A missing preview must not prevent selecting the animal.
    }
    return preview;
  }

  async add(
    actor: string,
    animalId: string,
    relativeId: string,
    relationship: RegisteredRelationship,
    familyPartnerId?: string,
  ) {
    if (animalId === relativeId)
      throw new InvalidArgumentError('An animal cannot be its own relative');
    if (
      familyPartnerId !== undefined &&
      (relationship !== 'CHILD' ||
        familyPartnerId === animalId ||
        familyPartnerId === relativeId)
    )
      throw new InvalidArgumentError(
        'A shared child requires two distinct parents',
      );
    const ids = [animalId, relativeId];
    if (familyPartnerId) ids.push(familyPartnerId);
    return this.writes.run(
      ids,
      actor,
      async () => {
        const animals = await this.access.findOwnedAnimals(ids, actor);
        const animal = animals.get(animalId)!;
        const relative = animals.get(relativeId)!;
        const at = new Date().toISOString();
        const source = { id: animalId, sex: animal.sex.value };
        const target = { id: relativeId, sex: relative.sex.value };
        const link = registeredLink(source, target, relationship, at);
        const partner = familyPartnerId && {
          id: familyPartnerId,
          sex: animals.get(familyPartnerId)!.sex.value,
        };
        const result = await this.store.saveLink(
          link,
          partner
            ? {
                partnerLinkId: registeredLink(source, partner, 'PARTNER', at)
                  ._id,
                secondParentLink: registeredLink(partner, target, 'CHILD', at),
              }
            : undefined,
          relationship === 'SIBLING'
            ? {
                actorId: actor,
                animalId,
                relativeAnimalId: relativeId,
                sourceName: animal.name.value,
                targetName: relative.name.value,
              }
            : undefined,
        );
        return {
          created: result.created,
          link: registeredLinkView(animalId, result.link, {
            id: relativeId,
            name: relative.name.value,
            code: relative.code.value,
            ...(relative.birthDate && { birthDate: relative.birthDate.value }),
            ...animalLifeStatus(relative),
          }),
        };
      },
      { kind: 'GENEALOGY_REGISTERED_LINK' },
    );
  }

  remove(
    actor: string,
    animalId: string,
    relativeId: string,
    relationship: RegisteredRelationship,
  ) {
    return this.writes.run(
      [animalId],
      actor,
      () => this.store.removeLink(animalId, relativeId, relationship),
      { kind: 'GENEALOGY_REGISTERED_UNLINK' },
    );
  }

  async list(actor: string, animalId: string, limit: number, cursor?: string) {
    await this.access.findOwnedAnimal(animalId, actor);
    const items = await this.store.listLinks(
      animalId,
      limit + 1,
      cursor,
      actor,
    );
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
