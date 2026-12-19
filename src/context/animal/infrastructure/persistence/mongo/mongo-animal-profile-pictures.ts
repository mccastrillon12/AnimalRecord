import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { isReservedArchiveGenerationKey } from '../../../../animal-media/domain/animal-media-upload';
import type { FlowCollection } from '../../../../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../../../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../../../../shared/domain/errors/ConflictError';
import type { AwsS3StorageService } from '../../../../shared/infrastructure/storage/aws-s3-storage.service';
import type {
  AnimalProfilePictureChange,
  AnimalProfilePictureStore,
} from '../../../domain/animal-profile-picture-store';

const cleanup: FlowCollection = {
  name: 'animal_profile_picture_cleanup',
  management: 'OWNED',
  indexes: [
    {
      id: 'PROFILE_PICTURE_CLEANUP_DUE',
      key: { state: 1, nextAttemptAt: 1, _id: 1 },
    },
  ],
};
type Cleanup = {
  _id: string;
  animalId: string;
  ownerId: string;
  url: string;
  state: 'PENDING' | 'DELETED' | 'PRESERVED';
  nextAttemptAt: string;
};
const read = {
  readPreference: 'primary',
  readConcern: { level: 'majority' },
  maxTimeMS: 5000,
} as const;
const write = { writeConcern: { w: 'majority' } } as const;
const retryInterval = 5 * 60_000;

function disposableKey(key: string, animalId: string, ownerId: string) {
  const prefix = `users/${ownerId}/animals/${animalId}/`;
  return (
    key.startsWith(prefix) &&
    /^profile_\d+\.(jpeg|png|webp)$/.test(key.slice(prefix.length)) &&
    !isReservedArchiveGenerationKey(key)
  );
}

@Injectable()
export class MongoAnimalProfilePictures
  implements AnimalProfilePictureStore, OnModuleInit
{
  private readonly logger = new Logger(MongoAnimalProfilePictures.name);
  private prepared = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @Inject('IStorageService')
    private readonly storage: Pick<
      AwsS3StorageService,
      'getFileKey' | 'deleteAnimalProfileObject'
    >,
  ) {}

  async onModuleInit() {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [cleanup.name],
      this.logger,
      'animal-profile-picture',
      [cleanup],
    );
  }

  private db() {
    if (!this.connection.db || !this.prepared)
      throw new ServiceUnavailableException(
        'Animal picture storage is unavailable',
      );
    return this.connection.db;
  }

  async change({
    animalId,
    ownerId,
    previousUrl,
    nextUrl,
  }: AnimalProfilePictureChange) {
    const db = this.db();
    const jobs = db.collection<Cleanup>(cleanup.name);
    const nextKey = nextUrl && this.storage.getFileKey(nextUrl);
    const previousKey = previousUrl && this.storage.getFileKey(previousUrl);
    const at = new Date().toISOString();
    return this.connection.transaction(
      async (session) => {
        if (
          nextKey &&
          (await jobs.findOne(
            { _id: nextKey },
            { session, projection: { _id: 1 } },
          ))
        )
          throw new ConflictError(
            'The picture has been retired. Upload a new picture.',
          );
        const result = await db.collection('animals').updateOne(
          {
            id: animalId,
            ownerId,
            profilePictureUrl: previousUrl || { $in: [null, ''] },
          },
          nextUrl
            ? { $set: { profilePictureUrl: nextUrl, updatedAt: at } }
            : { $set: { updatedAt: at }, $unset: { profilePictureUrl: '' } },
          { session },
        );
        if (!result.matchedCount) return false;
        if (
          previousUrl &&
          previousKey &&
          previousKey !== nextKey &&
          disposableKey(previousKey, animalId, ownerId)
        )
          await jobs.updateOne(
            { _id: previousKey },
            {
              $setOnInsert: {
                animalId,
                ownerId,
                url: previousUrl,
                state: 'PENDING',
                nextAttemptAt: at,
              },
            },
            { session, upsert: true },
          );
        return true;
      },
      {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        ...write,
      },
    );
  }

  async cleanupDue(now: Date, limit = 10) {
    const db = this.db();
    const jobs = db.collection<Cleanup>(cleanup.name);
    const due = {
      state: 'PENDING' as const,
      nextAttemptAt: { $lte: now.toISOString() },
    };
    for (let i = 0; i < limit; i++) {
      const retryAt = new Date(now.getTime() + retryInterval).toISOString();
      const job = await jobs.findOneAndUpdate(
        due,
        { $set: { nextAttemptAt: retryAt } },
        {
          ...write,
          sort: { nextAttemptAt: 1, _id: 1 },
          returnDocument: 'after',
        },
      );
      if (!job) return;
      try {
        const state = await this.clean(job);
        await jobs.updateOne(
          { _id: job._id, state: 'PENDING', nextAttemptAt: retryAt },
          { $set: { state } },
          write,
        );
      } catch {
        this.logger.warn('Animal picture cleanup is pending retry');
      }
    }
  }

  private async clean({
    _id: key,
    animalId,
    ownerId,
    url,
  }: Cleanup): Promise<'DELETED' | 'PRESERVED'> {
    if (
      this.storage.getFileKey(url) !== key ||
      !disposableKey(key, animalId, ownerId)
    )
      return 'PRESERVED';
    const db = this.db();
    const options = { ...read, projection: { _id: 1 } };
    const current = await db
      .collection<{ profilePictureUrl?: string }>('animals')
      .findOne(
        { id: animalId },
        { ...read, projection: { profilePictureUrl: 1 } },
      );
    if (
      current?.profilePictureUrl &&
      this.storage.getFileKey(current.profilePictureUrl) === key
    )
      return 'PRESERVED';
    const file = await db.collection('animal_ownership_archive_files').findOne(
      {
        $or: [
          { sourceKey: key },
          { historicalKey: key },
          { recipientStagingKey: key },
          { recipientFinalKey: key },
        ],
      },
      options,
    );
    if (
      file ||
      (await db.collection('animal_ownership_archive_entries').findOne(
        {
          kind: 'ANIMAL',
          resourceId: animalId,
          'payload.profilePictureUrl': url,
        },
        options,
      ))
    )
      return 'PRESERVED';
    await this.storage.deleteAnimalProfileObject(key);
    return 'DELETED';
  }
}
