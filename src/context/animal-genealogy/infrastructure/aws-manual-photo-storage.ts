import { Injectable } from '@nestjs/common';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { versionedMedia } from '../../animal-media/domain/animal-media-upload';
import { ExternalServiceError } from '../../shared/domain/errors/ExternalServiceError';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { EnvironmentConfigService } from '../../shared/infrastructure/config/environment/environment.service';
import { type ManualPhotoStorage } from '../domain/manual-relative-photo';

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

  async write(
    key: string,
    body: Buffer,
    metadata: Parameters<ManualPhotoStorage['write']>[2],
  ) {
    const location = { Bucket: this.bucket, Key: key };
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
      head.ChecksumSHA256 !== metadata.checksum ||
      head.ContentLength !== body.length ||
      head.ContentType !== metadata.contentType ||
      head.Metadata?.['genealogy-previous-revision'] !==
        metadata.expectedRevision
    )
      throw new ConflictError(
        'Idempotency-Key is already used for a different photo upload',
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
