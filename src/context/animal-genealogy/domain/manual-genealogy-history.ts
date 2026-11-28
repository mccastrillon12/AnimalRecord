import type { ArchiveDefinition } from '../../animal-transfer/domain/ownership-archive';
import type { ManualRelativePhoto } from './manual-relative-photo';
import type { ManualRelativeRecord } from './manual-relative';

export const MANUAL_GENEALOGY_HISTORY = Symbol('ManualGenealogyHistory');

export type ManualGenealogyCut = {
  archive: ArchiveDefinition;
  retainUntil: string;
  rows: Array<{
    source: ManualRelativeRecord;
    archivedPhoto?: ManualRelativePhoto;
    recipientPhoto?: ManualRelativePhoto;
  }>;
};

export type ManualGenealogyHistory = {
  _id: string;
  kind: 'CUT';
  ownerId: string;
  animalId: string;
  archiveId: string;
  capturedAt: string;
  periodId: string;
};

export type ArchivedManualRelative = {
  _id: string;
  kind: 'RELATIVE';
  periodId: string;
  relative: ManualRelativeRecord;
};

export interface ManualGenealogyHistoryStore {
  findCut(
    ownerId: string,
    periodId: string,
  ): Promise<ManualGenealogyHistory | null>;
  listArchived(
    periodId: string,
    limit: number,
    after?: string,
  ): Promise<ManualRelativeRecord[]>;
  findArchived(
    periodId: string,
    relativeId: string,
  ): Promise<ManualRelativeRecord | null>;
}
