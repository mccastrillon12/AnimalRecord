import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import type { ManualRelativePhoto } from '../../src/context/animal-genealogy/domain/manual-relative-photo';
import { AwsManualPhotoStorage } from '../../src/context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';
import { ExternalServiceError } from '../../src/context/shared/domain/errors/ExternalServiceError';
import type { EnvironmentConfigService } from '../../src/context/shared/infrastructure/config/environment/environment.service';

jest.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: jest.fn() }));

const key = 'users/actor/animals/root/genealogy/relative/photos/revision';
const content = Buffer.from('ffd8ffd9', 'hex');
const metadata = {
  contentType: 'image/jpeg',
  checksum: createHash('sha256').update(content).digest('base64'),
  expectedRevision: '0',
} as const;
const stored = {
  VersionId: 'confirmed-version',
  ChecksumSHA256: metadata.checksum,
  ContentLength: content.length,
  ContentType: metadata.contentType,
  Metadata: { 'genealogy-previous-revision': '0' },
};

describe('Versioned S3 storage for manual relative photos', () => {
  let adapter: AwsManualPhotoStorage;
  let send: jest.SpyInstance;

  beforeEach(() => {
    adapter = new AwsManualPhotoStorage({
      getAwsS3BucketName: () => 'synthetic-bucket',
      getAwsS3Region: () => 'us-east-1',
    } as EnvironmentConfigService);
    send = jest.spyOn(S3Client.prototype, 'send').mockImplementation(() => {
      throw new Error('Unexpected S3 request');
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('uses conditional PUT and verifies the exact returned version', async () => {
    send
      .mockResolvedValueOnce({ VersionId: stored.VersionId })
      .mockResolvedValueOnce(stored);
    await expect(adapter.write(key, content, metadata)).resolves.toBe(
      stored.VersionId,
    );
    const [[put], [head]] = send.mock.calls as [
      [PutObjectCommand],
      [HeadObjectCommand],
    ];
    expect(put).toBeInstanceOf(PutObjectCommand);
    expect(put.input).toMatchObject({
      Key: key,
      IfNoneMatch: '*',
      Body: content,
      ChecksumSHA256: metadata.checksum,
      CacheControl: 'private, no-store',
      Metadata: stored.Metadata,
    });
    expect(head).toBeInstanceOf(HeadObjectCommand);
    expect(head.input).toMatchObject({
      Key: key,
      VersionId: stored.VersionId,
      ChecksumMode: 'ENABLED',
    });
  });

  it('reconciles a lost PUT response without sending another write', async () => {
    send
      .mockRejectedValueOnce(new Error('Timeout'))
      .mockResolvedValueOnce(stored);
    await expect(adapter.write(key, content, metadata)).resolves.toBe(
      stored.VersionId,
    );
    expect(send).toHaveBeenCalledTimes(2);
    const [, [command]] = send.mock.calls as [unknown[], [HeadObjectCommand]];
    expect(command.input.VersionId).toBeUndefined();
  });

  it.each([
    { ChecksumSHA256: 'different' },
    { Metadata: { 'genealogy-previous-revision': 'different' } },
  ])(
    'reports a conflict if the existing object has different evidence %j',
    async (different) => {
      send
        .mockRejectedValueOnce(new Error('Already exists'))
        .mockResolvedValueOnce({ ...stored, ...different });
      await expect(
        adapter.write(key, content, metadata),
      ).rejects.toBeInstanceOf(ConflictError);
    },
  );

  it('rejects files without a stable S3 version', async () => {
    send
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ ...stored, VersionId: 'null' });
    await expect(adapter.write(key, content, metadata)).rejects.toBeInstanceOf(
      ExternalServiceError,
    );
  });

  it('signs GET only for the explicit version', async () => {
    const sign = jest.mocked(getSignedUrl);
    sign.mockResolvedValueOnce('https://example.invalid/signed');
    await expect(adapter.download(key, stored.VersionId)).resolves.toEqual({
      downloadUrl: 'https://example.invalid/signed',
      expiresIn: 300,
    });
    const command = sign.mock.calls[0][1] as GetObjectCommand;
    expect(command).toBeInstanceOf(GetObjectCommand);
    expect(command.input).toMatchObject({
      Key: key,
      VersionId: stored.VersionId,
      ResponseCacheControl: 'private, no-store',
      ResponseContentDisposition: 'inline',
    });
  });

  it('copies a pinned source to both owner prefixes with verifiable retention', async () => {
    const target = {
      bucket: 'synthetic-bucket',
      expectedBucketOwner: '123456789012',
      retainUntil: '2035-01-01T00:00:00.000Z',
    };
    const photo: ManualRelativePhoto = {
      ...metadata,
      ownerId: 'actor',
      revision: 'revision',
      size: content.length,
      versionId: 'source-version',
    };
    const retention = {
      ObjectLockMode: 'COMPLIANCE',
      ObjectLockRetainUntilDate: new Date(target.retainUntil),
    };
    send
      .mockResolvedValueOnce({
        VersionId: photo.versionId,
        ContentType: photo.contentType,
        ContentLength: photo.size,
        Body: Readable.from([content]),
      })
      .mockResolvedValueOnce({ VersionId: 'historical-version' })
      .mockResolvedValueOnce({
        ...stored,
        ...retention,
        VersionId: 'historical-version',
      })
      .mockRejectedValueOnce(new Error('The recipient PUT response was lost'))
      .mockResolvedValueOnce({
        ...stored,
        ...retention,
        VersionId: 'recipient-version',
      });
    await expect(
      adapter.copyForTransfer(key, photo, ['historical', 'recipient'], target),
    ).resolves.toEqual(['historical-version', 'recipient-version']);
    const [[read], [archivePut], , [recipientPut]] = send.mock.calls as [
      [GetObjectCommand],
      [PutObjectCommand],
      unknown[],
      [PutObjectCommand],
      unknown[],
    ];
    expect(read.input).toMatchObject({
      Key: key,
      VersionId: 'source-version',
      ExpectedBucketOwner: target.expectedBucketOwner,
    });
    expect(archivePut.input).toMatchObject({
      ...retention,
      Key: 'historical',
      IfNoneMatch: '*',
      ChecksumSHA256: metadata.checksum,
    });
    expect(recipientPut.input).toMatchObject({
      ...retention,
      Key: 'recipient',
      IfNoneMatch: '*',
    });
  });

  it('refuses to publish copied photos without object retention', async () => {
    const photo: ManualRelativePhoto = {
      ...metadata,
      ownerId: 'actor',
      revision: 'revision',
      size: content.length,
      versionId: 'source-version',
    };
    send
      .mockResolvedValueOnce({
        VersionId: photo.versionId,
        ContentType: photo.contentType,
        ContentLength: photo.size,
        Body: Readable.from([content]),
      })
      .mockResolvedValueOnce({ VersionId: stored.VersionId })
      .mockResolvedValueOnce(stored);
    await expect(
      adapter.copyForTransfer(key, photo, ['historical'], {
        bucket: 'synthetic-bucket',
        expectedBucketOwner: '123456789012',
        retainUntil: '2035-01-01T00:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(ExternalServiceError);
  });
});
