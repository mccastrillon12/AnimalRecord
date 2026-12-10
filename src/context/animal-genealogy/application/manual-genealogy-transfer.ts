import { Inject, Injectable } from '@nestjs/common';
import { v5 as uuidFromKey } from 'uuid';
import type { ArchiveDefinition } from '../../animal-transfer/domain/ownership-archive';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { type ManualGenealogyCut } from '../domain/manual-genealogy-history';
import {
  MANUAL_PHOTO_STORAGE,
  NO_MANUAL_PHOTO,
  historicalManualPhotoKey,
  manualPhotoKey,
  type ManualPhotoCopyTarget,
  type ManualPhotoStorage,
} from '../domain/manual-relative-photo';
import {
  MANUAL_RELATIVE_STORE,
  type ManualRelativeStore,
} from '../domain/manual-relative';

@Injectable()
export class ManualGenealogyTransfer {
  constructor(
    @Inject(MANUAL_RELATIVE_STORE)
    private readonly relatives: ManualRelativeStore,
    @Inject(MANUAL_PHOTO_STORAGE) private readonly storage: ManualPhotoStorage,
  ) {}

  async prepare(
    archive: ArchiveDefinition,
    target: ManualPhotoCopyTarget,
  ): Promise<ManualGenealogyCut> {
    const { animalId, ownerId, recipientId } = archive;
    const rows: ManualGenealogyCut['rows'] = [];
    let after: string | undefined;
    do {
      const page = await this.relatives.list(animalId, 50, after, 'TRANSFER');
      if (!page.length) break;
      for (const source of page) {
        const { photo, _id } = source;
        if (!photo) {
          rows.push({ source });
          continue;
        }
        if (photo.ownerId !== ownerId)
          throw new ConflictError(
            'The genealogy photo belongs to another ownership period',
          );

        const revision = uuidFromKey(
          `https://animalrecord.app/genealogy/transfer/${archive.id}/${_id}/${photo.revision}`,
          uuidFromKey.URL,
        );
        const [archivedVersion, recipientVersion] =
          await this.storage.copyForTransfer(
            manualPhotoKey(ownerId, animalId, _id, photo.revision),
            photo,
            [
              historicalManualPhotoKey(
                ownerId,
                animalId,
                archive.id,
                _id,
                photo.revision,
              ),
              manualPhotoKey(recipientId, animalId, _id, revision),
            ],
            target,
          );
        rows.push({
          source,
          archivedPhoto: { ...photo, versionId: archivedVersion },
          recipientPhoto: {
            ...photo,
            revision,
            ownerId: recipientId,
            versionId: recipientVersion,
            expectedRevision: NO_MANUAL_PHOTO,
          },
        });
      }
      after = page[page.length - 1]._id;
    } while (after);
    return { archive, rows, retainUntil: target.retainUntil };
  }
}
