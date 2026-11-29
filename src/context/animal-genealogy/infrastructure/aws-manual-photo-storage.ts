import { Injectable } from '@nestjs/common';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHash } from 'node:crypto';
import { versionedMedia } from '../../animal-media/domain/animal-media-upload';
import { ExternalServiceError } from '../../shared/domain/errors/ExternalServiceError';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { EnvironmentConfigService } from '../../shared/infrastructure/config/environment/environment.service';
import {
  MANUAL_PHOTO_MAX_BYTES,
  NO_MANUAL_PHOTO,
  type ManualPhotoCopyTarget,
  type ManualPhotoStorage,
  type ManualRelativePhoto,
} from '../domain/manual-relative-photo';

@Injectable()
export class AwsManualPhotoStorage implements ManualPhotoStorage {
  private readonly bucket: string;
  private readonly client: S3Client;

  constructor(config: EnvironmentConfigService) {
    this.bucket = config.getAwsS3BucketName();
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    this.client = new S3Client({
      region: config.getAwsS3Region(),
      maxAttempts: 1,
      credentials:
        accessKeyId && secretAccessKey
          ? {
              accessKeyId,
              secretAccessKey,
              sessionToken: process.env.AWS_SESSION_TOKEN,
            }
          : undefined,
    });
  }

  write(
    key: string,
    body: Buffer,
    metadata: Parameters<ManualPhotoStorage['write']>[2],
  ) {
    return this.putVerified(key, body, metadata);
  }

  async copyForTransfer(
    sourceKey: string,
    photo: ManualRelativePhoto,
    destinations: readonly string[],
    target: ManualPhotoCopyTarget,
  ): Promise<string[]> {
    if (
      target.bucket !== this.bucket ||
      !/^\d{12}$/.test(target.expectedBucketOwner) ||
      !(Date.parse(target.retainUntil) > Date.now())
    )
      throw new ConflictError(
        'The genealogy transfer storage target is invalid',
      );
    if (
      !versionedMedia(photo.versionId) ||
      !Number.isSafeInteger(photo.size) ||
      photo.size < 1 ||
      photo.size > MANUAL_PHOTO_MAX_BYTES
    )
      throw new ConflictError('The genealogy source photo revision is invalid');

    const body = await this.readPinnedPhoto(
      sourceKey,
      photo,
      target.expectedBucketOwner,
    );
    const versions: string[] = [];
    for (const key of destinations) {
      versions.push(
        await this.putVerified(
          key,
          body,
          {
            contentType: photo.contentType,
            checksum: photo.checksum,
            expectedRevision: NO_MANUAL_PHOTO,
          },
          target,
        ),
      );
    }
    return versions;
  }

  private async readPinnedPhoto(
    key: string,
    photo: ManualRelativePhoto,
    expectedBucketOwner: string,
  ) {
    try {
      const source = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          VersionId: photo.versionId,
          ExpectedBucketOwner: expectedBucketOwner,
        }),
        { abortSignal: AbortSignal.timeout(8000) },
      );
      try {
        if (
          source.VersionId !== photo.versionId ||
          source.ContentType !== photo.contentType ||
          source.ContentLength !== photo.size ||
          !source.Body ||
          !(Symbol.asyncIterator in source.Body)
        )
          throw new ConflictError(
            'The pinned genealogy source photo differs from its record',
          );
        let size = 0;
        const chunks: Uint8Array[] = [];
        for await (const chunk of source.Body as AsyncIterable<Uint8Array>) {
          size += chunk.byteLength;
          if (size > photo.size)
            throw new ConflictError(
              'The pinned genealogy photo exceeds its original size',
            );
          chunks.push(chunk);
        }
        const body = Buffer.concat(chunks, size);
        if (
          size !== photo.size ||
          createHash('sha256').update(body).digest('base64') !== photo.checksum
        )
          throw new ConflictError(
            'The pinned genealogy photo checksum does not match',
          );
        return body;
      } finally {
        if (source.Body && 'destroy' in source.Body) source.Body.destroy();
      }
    } catch (error) {
      if (error instanceof ConflictError) throw error;
      throw new ExternalServiceError(
        'The genealogy source photo could not be read from S3',
      );
    }
  }

  private async putVerified(
    key: string,
    body: Buffer,
    metadata: Parameters<ManualPhotoStorage['write']>[2],
    retention?: ManualPhotoCopyTarget,
  ) {
    const location = {
      Bucket: this.bucket,
      Key: key,
      ...(retention && { ExpectedBucketOwner: retention.expectedBucketOwner }),
    };
    let versionId: string | undefined;
    try {
      const result = await this.client.send(
        new PutObjectCommand({
          ...location,
          IfNoneMatch: '*',
          Body: body,
          ContentLength: body.length,
          ContentType: metadata.contentType,
          CacheControl: 'private, no-store',
          ChecksumSHA256: metadata.checksum,
          ...(retention && {
            ObjectLockMode: 'COMPLIANCE' as const,
            ObjectLockRetainUntilDate: new Date(retention.retainUntil),
          }),
          Metadata: {
            'genealogy-previous-revision': metadata.expectedRevision,
          },
        }),
        { abortSignal: AbortSignal.timeout(8000) },
      );
      versionId = result.VersionId;
    } catch {
      // A timeout or a collision can accompany a stored object. Inspect it before publishing.
    }
    const head = await this.client
      .send(
        new HeadObjectCommand({
          ...location,
          ...(versionId && { VersionId: versionId }),
          ChecksumMode: 'ENABLED',
        }),
        { abortSignal: AbortSignal.timeout(5000) },
      )
      .catch(() => {
        throw new ExternalServiceError(
          'The genealogy photo could not be verified in S3; retry with the same Idempotency-Key',
        );
      });
    if (
      !versionedMedia(head.VersionId) ||
      (versionId && head.VersionId !== versionId)
    )
      throw new ExternalServiceError(
        'A versioned genealogy photo could not be verified in S3',
      );
    if (!head.ChecksumSHA256)
      throw new ExternalServiceError(
        'The genealogy photo checksum is unavailable in S3',
      );
    if (
      retention &&
      (head.ObjectLockMode !== 'COMPLIANCE' ||
        !(
          (head.ObjectLockRetainUntilDate?.getTime() ?? 0) >=
          Date.parse(retention.retainUntil)
        ))
    )
      throw new ExternalServiceError(
        'The genealogy transfer photo retention could not be verified',
      );
    if (
      head.ChecksumSHA256 !== metadata.checksum ||
      head.ContentLength !== body.length ||
      head.ContentType !== metadata.contentType ||
      head.Metadata?.['genealogy-previous-revision'] !==
        metadata.expectedRevision
    )
      throw new ConflictError(
        retention
          ? 'The genealogy transfer photo differs from its pinned source'
          : 'Idempotency-Key is already used for a different photo upload',
      );
    return head.VersionId;
  }

  async download(key: string, versionId: string) {
    if (!versionedMedia(versionId))
      throw new ExternalServiceError(
        'A versioned genealogy photo could not be verified in S3',
      );
    const expiresIn = 300;
    try {
      const downloadUrl = await getSignedUrl(
        this.client,
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          VersionId: versionId,
          ResponseCacheControl: 'private, no-store',
          ResponseContentDisposition: 'inline',
        }),
        { expiresIn },
      );
      return { downloadUrl, expiresIn };
    } catch {
      throw new ExternalServiceError(
        'The genealogy photo download could not be signed',
      );
    }
  }
}
