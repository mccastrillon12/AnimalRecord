import { Inject, Injectable } from '@nestjs/common';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  MANUAL_GENEALOGY_HISTORY,
  type ManualGenealogyHistoryStore,
} from '../domain/manual-genealogy-history';
import {
  MANUAL_PHOTO_STORAGE,
  historicalManualPhotoKey,
  type ManualPhotoStorage,
} from '../domain/manual-relative-photo';
import { manualRelativeView } from './animal-genealogy';

@Injectable()
export class ManualGenealogyHistoryReader {
  constructor(
    @Inject(MANUAL_GENEALOGY_HISTORY)
    private readonly history: ManualGenealogyHistoryStore,
    @Inject(MANUAL_PHOTO_STORAGE) private readonly storage: ManualPhotoStorage,
  ) {}

  async list(actor: string, periodId: string, limit: number, cursor?: string) {
    const cut = await this.findCut(actor, periodId);
    const rows = await this.history.listArchived(periodId, limit + 1, cursor);
    const page = rows.slice(0, limit);
    return {
      animalId: cut.animalId,
      periodId,
      capturedAt: cut.capturedAt,
      readOnly: true,
      items: page.map(manualRelativeView),
      ...(rows.length > limit && { nextCursor: page[page.length - 1]._id }),
    };
  }

  async download(actor: string, periodId: string, relativeId: string) {
    const cut = await this.findCut(actor, periodId);
    const relative = await this.history.findArchived(periodId, relativeId);
    const photo = relative?.photo;
    if (!photo || photo.ownerId !== actor || relative.animalId !== cut.animalId)
      throw new ResourceNotFoundError(
        'Historical genealogy photo was not found',
      );
    const url = await this.storage.download(
      historicalManualPhotoKey(
        actor,
        cut.animalId,
        cut.archiveId,
        relativeId,
        photo.revision,
      ),
      photo.versionId,
    );
    return { ...url, photoRevision: photo.revision };
  }

  private async findCut(actor: string, periodId: string) {
    const cut = await this.history.findCut(actor, periodId);
    if (!cut)
      throw new ResourceNotFoundError('Genealogy history was not found');
    return cut;
  }
}
