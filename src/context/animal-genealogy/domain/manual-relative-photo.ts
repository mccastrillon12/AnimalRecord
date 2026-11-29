export const NO_MANUAL_PHOTO = '0';
export const MANUAL_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const MANUAL_PHOTO_STORAGE = Symbol('ManualPhotoStorage');

export type ManualPhotoContentType = 'image/jpeg' | 'image/png' | 'image/webp';

export type ManualRelativePhoto = {
  revision: string;
  expectedRevision: string;
  ownerId: string;
  versionId: string;
  checksum: string;
  contentType: ManualPhotoContentType;
  size: number;
};

export type ManualPhotoCopyTarget = {
  bucket: string;
  expectedBucketOwner: string;
  retainUntil: string;
};

export function manualPhotoKey(
  ownerId: string,
  animalId: string,
  relativeId: string,
  revision: string,
): string {
  return `users/${ownerId}/animals/${animalId}/genealogy/${relativeId}/photos/${revision}`;
}

export function historicalManualPhotoKey(
  ownerId: string,
  animalId: string,
  archiveId: string,
  relativeId: string,
  revision: string,
): string {
  return `users/${ownerId}/animals/${animalId}/ownership-archives/${archiveId}/genealogy/${relativeId}/photos/${revision}`;
}

export interface ManualPhotoStorage {
  write(
    key: string,
    body: Buffer,
    metadata: Pick<
      ManualRelativePhoto,
      'contentType' | 'checksum' | 'expectedRevision'
    >,
  ): Promise<string>;
  download(
    key: string,
    versionId: string,
  ): Promise<{ downloadUrl: string; expiresIn: number }>;
  copyForTransfer(
    sourceKey: string,
    photo: ManualRelativePhoto,
    destinations: readonly string[],
    target: ManualPhotoCopyTarget,
  ): Promise<string[]>;
}
