import { Injectable, Inject } from '@nestjs/common';
import { AnimalRepository } from '../../domain/animalRepository';
import { ResourceNotFoundError } from '../../../shared/domain/errors/ResourceNotFoundError';
import { Uuid } from '../../../shared/domain/value-object/Uuid';
import { IStorageService } from '../../../user/domain/ports/IStorageService';
import { InvalidArgumentError } from '../../../shared/domain/errors/InvalidArgumentError';
import { ConflictError } from '../../../shared/domain/errors/ConflictError';
import { ForbiddenError } from '../../../shared/domain/errors/ForbiddenError';
import {
  ANIMAL_PROFILE_PICTURE_STORE,
  type AnimalProfilePictureStore,
} from '../../domain/animal-profile-picture-store';
import { AnimalMediaUploads } from '../../../animal-media/application/animal-media-uploads';
import {
  MediaConfirmationContext,
  mediaConfirmationContext,
} from '../../../animal-media/domain/media-confirmation-context';

@Injectable()
export class UpdateAnimalProfilePictureUseCase {
  constructor(
    @Inject('AnimalRepository')
    private readonly animalRepository: AnimalRepository,
    @Inject('IStorageService') private readonly storageService: IStorageService,
    private readonly uploads: AnimalMediaUploads,
    @Inject(ANIMAL_PROFILE_PICTURE_STORE)
    private readonly pictures: AnimalProfilePictureStore,
  ) {}

  async run(
    animalId: string,
    finalUrl: string,
    actorId: string,
    context?: MediaConfirmationContext,
  ): Promise<void> {
    const confirmation =
      context !== undefined
        ? mediaConfirmationContext(context, {
            animalId,
            kind: 'PROFILE_CONFIRM',
          })
        : undefined;
    const animal = await this.ownedAnimal(animalId, actorId);
    if (confirmation)
      mediaConfirmationContext(confirmation, {
        animalId,
        ownerId: animal.ownerId.value,
        kind: 'PROFILE_CONFIRM',
      });

    if (finalUrl === '') {
      await this.removePicture(animalId, actorId, animal.profilePictureUrl);
      return;
    }
    if (typeof finalUrl !== 'string')
      throw new InvalidArgumentError('A picture URL is required');
    const prefix = `users/${animal.ownerId.value}/animals/${animalId}/`;
    const key = this.storageService.getFileKey(finalUrl);
    if (
      !key?.startsWith(prefix) ||
      !/^profile_\d+\.(jpeg|png|webp)$/.test(key.slice(prefix.length))
    ) {
      throw new InvalidArgumentError(
        'The picture URL must belong to this animal and owner',
      );
    }
    const previousUrl = animal.profilePictureUrl;
    await this.uploads.confirm(
      animal.ownerId.value,
      animalId,
      finalUrl,
      undefined,
      undefined,
      previousUrl,
      ...(confirmation ? [confirmation] : []),
    );
    if (previousUrl === finalUrl) return;
    if (
      await this.pictures.change({
        animalId,
        ownerId: actorId,
        previousUrl,
        nextUrl: finalUrl,
      })
    )
      return;
    if (
      (await this.ownedAnimal(animalId, actorId)).profilePictureUrl !== finalUrl
    )
      throw new ConflictError(
        'The animal picture changed. Reload the animal before editing.',
      );
  }

  async remove(animalId: string, actorId: string): Promise<void> {
    const { profilePictureUrl } = await this.ownedAnimal(animalId, actorId);
    await this.removePicture(animalId, actorId, profilePictureUrl);
  }

  private async removePicture(
    animalId: string,
    actorId: string,
    previousUrl?: string,
  ) {
    if (!previousUrl) return;
    if (await this.pictures.change({ animalId, ownerId: actorId, previousUrl }))
      return;
    if ((await this.ownedAnimal(animalId, actorId)).profilePictureUrl)
      throw new ConflictError(
        'The animal picture changed. Reload the animal before deleting it.',
      );
  }

  private async ownedAnimal(animalId: string, actorId: string) {
    const animal = await this.animalRepository.findById(new Uuid(animalId));
    if (!animal) throw new ResourceNotFoundError('Animal not found');
    if (!actorId || animal.ownerId.value !== actorId)
      throw new ForbiddenError('The animal does not belong to the user');
    return animal;
  }
}
