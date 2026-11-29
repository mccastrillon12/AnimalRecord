import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { Uuid } from '../../shared/domain/value-object/Uuid';
import { validate as isUuid } from 'uuid';
import { archiveHash } from './ownership-archive';

export const S3_OBJECT_KEY_MAX_BYTES = 1024;

/** Chosen before any copy. Never probes S3 or changes an already issued intent. */
export function archiveGenerationKey(
  archiveId: string,
  fileId: string,
  plannedKey: string,
  options?: { compactInheritedGenerations: boolean },
): string {
  new Uuid(archiveId);
  const parts = plannedKey.split('/');
  const fail = (): never => {
    throw new ConflictError('Unsupported archive generation destination');
  };
  if (
    !/^[a-f0-9]{64}$/.test(fileId) ||
    parts[0] !== 'users' ||
    parts[2] !== 'animals' ||
    parts.length < 5 ||
    parts.some((p) => !p || p === '.' || p === '..' || p.includes('\\'))
  )
    fail();
  new Uuid(parts[1]);
  new Uuid(parts[3]);
  const prefix = parts.slice(0, 4).join('/');
  const relative = parts.slice(4).join('/');
  const photo = /^profile_\d+\.(jpeg|png|webp)$/.exec(relative);
  let key: string;
  if (photo) {
    // Decimal opaque identifier preserves current profile/media guard syntax.
    const identity = archiveHash(['ARCHIVE_GENERATION_V1', archiveId, fileId]);
    key = `${prefix}/profile_000${BigInt(`0x${identity}`).toString().padStart(78, '0')}.${photo[1]}`;
  } else {
    if (
      !['diary', 'medical-documents', 'retained-history'].includes(parts[4]) ||
      parts.length < 6
    )
      fail();
    const parent = parts.slice(0, -1);
    const suffix = `/transfer-generations/${archiveId}/${fileId}/${parts[parts.length - 1]}`;
    key = parent.join('/') + suffix;
    if (
      options?.compactInheritedGenerations &&
      Buffer.byteLength(key, 'utf8') > S3_OBJECT_KEY_MAX_BYTES
    ) {
      // Remove only consecutive generated suffixes. The copy plan still pins
      // the exact source path and version, and the new file ID binds that path.
      while (
        parent.length > 7 &&
        parent.at(-3) === 'transfer-generations' &&
        isUuid(parent.at(-2)!) &&
        /^[a-f0-9]{64}$/.test(parent.at(-1)!)
      ) {
        parent.length -= 3;
      }
      key = parent.join('/') + suffix;
    }
  }
  if (Buffer.byteLength(key, 'utf8') > S3_OBJECT_KEY_MAX_BYTES) fail();
  return key;
}
