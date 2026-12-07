import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { validate as isUuid, v5 as uuidFromKey } from 'uuid';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../animal-transfer/application/animal-write-coordinator';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { ForbiddenError } from '../../shared/domain/errors/ForbiddenError';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  MANUAL_RELATIVE_STORE,
  type ManualRelativeStore,
} from '../domain/manual-relative';
import {
  MANUAL_PHOTO_MAX_BYTES,
  MANUAL_PHOTO_STORAGE,
  NO_MANUAL_PHOTO,
  manualPhotoKey,
  type ManualPhotoContentType,
  type ManualPhotoStorage,
  type ManualRelativePhoto,
} from '../domain/manual-relative-photo';

const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

function photoType(body: Buffer): ManualPhotoContentType {
  if (body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff)
    return 'image/jpeg';
  if (body.subarray(0, 8).equals(pngSignature)) return 'image/png';
  if (
    body.toString('latin1', 0, 4) === 'RIFF' &&
    body.toString('latin1', 8, 12) === 'WEBP'
  )
    return 'image/webp';
  throw new InvalidArgumentError('Only JPEG, PNG and WebP photos are accepted');
}

function photoPrecondition(ifMatch: string | undefined): string {
  const revision = /^"([^"]+)"$/.exec(ifMatch ?? '')?.[1];
  if (!revision || (revision !== NO_MANUAL_PHOTO && !isUuid(revision)))
    throw new InvalidArgumentError(
      'If-Match must be a quoted photo revision or "0"',
    );
  return revision.toLowerCase();
}

@Injectable()
export class ManualRelativePhotos {
  constructor(
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
    @Inject(MANUAL_RELATIVE_STORE)
    private readonly relatives: ManualRelativeStore,
    @Inject(MANUAL_PHOTO_STORAGE) private readonly storage: ManualPhotoStorage,
  ) {}

  async replace(
    actorId: string,
    animalId: string,
    relativeId: string,
    key: string,
    ifMatch: string,
    file: Buffer | undefined,
  ) {
    if (!isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const expectedRevision = photoPrecondition(ifMatch);
    if (!file?.length || file.length > MANUAL_PHOTO_MAX_BYTES)
      throw new InvalidArgumentError('A photo up to 2 MiB is required');
    const contentType = photoType(file);
    const checksum = createHash('sha256').update(file).digest('base64');
    const revision = uuidFromKey(
      `https://animalrecord.app/genealogy/photo/${animalId}/${relativeId}/${actorId}/${key.toLowerCase()}`,
      uuidFromKey.URL,
    );

    return this.writes.run(
      [animalId],
      actorId,
      async () => {
        const relative = await this.relative(animalId, relativeId);
        if ((await this.relatives.creatorId(relative)) !== actorId)
          throw new ForbiddenError(
            'Only the creator may edit this manual relative photo',
          );
        const current = relative.photo;
        if (current && current.ownerId !== actorId)
          throw new ConflictError(
            'The photo has not been prepared for the current owner',
          );
        if (current?.revision === revision)
          return this.replay(current, expectedRevision, checksum);
        if ((current?.revision ?? NO_MANUAL_PHOTO) !== expectedRevision)
          throw new ConflictError('The manual relative photo has changed');

        const versionId = await this.storage.write(
          manualPhotoKey(actorId, animalId, relativeId, revision),
          file,
          { contentType, checksum, expectedRevision },
        );
        const next: ManualRelativePhoto = {
          revision,
          expectedRevision,
          ownerId: actorId,
          versionId,
          checksum,
          contentType,
          size: file.length,
        };
        if (
          !(await this.relatives.replacePhoto(
            animalId,
            relativeId,
            expectedRevision,
            next,
          ))
        ) {
          const latest = (await this.relative(animalId, relativeId)).photo;
          if (latest?.revision === revision)
            return this.replay(latest, expectedRevision, checksum);
          throw new ConflictError('The manual relative photo has changed');
        }
        return { photoRevision: revision };
      },
      { kind: 'GENEALOGY_PHOTO_REPLACE' },
    );
  }

  async download(actorId: string, animalId: string, relativeId: string) {
    await this.access.findOwnedAnimal(animalId, actorId);
    const { photo } = await this.relative(animalId, relativeId);
    if (!photo)
      throw new ResourceNotFoundError('Manual relative photo was not found');
    if (photo.ownerId !== actorId)
      throw new ConflictError(
        'The photo has not been prepared for the current owner',
      );
    const url = await this.storage.download(
      manualPhotoKey(actorId, animalId, relativeId, photo.revision),
      photo.versionId,
    );
    await this.access.findOwnedAnimal(animalId, actorId);
    return { ...url, photoRevision: photo.revision };
  }

  private async relative(animalId: string, relativeId: string) {
    const row = await this.relatives.find(animalId, relativeId);
    if (!row)
      throw new ResourceNotFoundError(
        'Manual relative was not found in this tree',
      );
    return row;
  }

  private replay(
    photo: ManualRelativePhoto,
    expectedRevision: string,
    checksum: string,
  ) {
    if (
      photo.expectedRevision !== expectedRevision ||
      photo.checksum !== checksum
    )
      throw new ConflictError(
        'Idempotency-Key is already used for a different photo upload',
      );
    return { photoRevision: photo.revision };
  }
}
