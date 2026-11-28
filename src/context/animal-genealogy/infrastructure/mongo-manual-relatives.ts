import {
  Injectable,
  Logger,
  type OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type Connection, mongo } from 'mongoose';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { type FlowCollection } from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import {
  NO_MANUAL_PHOTO,
  type ManualRelativePhoto,
} from '../domain/manual-relative-photo';
import {
  type ManualRelativeRecord,
  type ManualRelativeStore,
} from '../domain/manual-relative';

const manualRelatives: FlowCollection = {
  name: 'animal_genealogy_manual_relatives',
  management: 'OWNED',
  indexes: [{ id: 'GENEALOGY_MANUAL_TREE_PAGE', key: { animalId: 1, _id: 1 } }],
};
const readOptions = {
  readPreference: 'primary',
  readConcern: { level: 'majority' },
  maxTimeMS: 5000,
  collation: { locale: 'simple' },
} as const;

@Injectable()
export class MongoManualRelatives implements ManualRelativeStore, OnModuleInit {
  private readonly logger = new Logger(MongoManualRelatives.name);
  private prepared = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit(): Promise<void> {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [manualRelatives.name],
      this.logger,
      'animal-genealogy',
      [manualRelatives],
    );
  }

  async find(
    animalId: string,
    id: string,
  ): Promise<ManualRelativeRecord | null> {
    return this.collection().findOne({ animalId, _id: id }, readOptions);
  }

  async list(
    animalId: string,
    limit: number,
    after?: string,
  ): Promise<ManualRelativeRecord[]> {
    return this.collection()
      .find({ animalId, ...(after && { _id: { $gt: after } }) }, readOptions)
      .sort({ _id: 1 })
      .limit(limit)
      .toArray();
  }

  async save(relative: ManualRelativeRecord) {
    let created = false;
    try {
      const result = await this.collection().updateOne(
        { _id: relative._id },
        { $setOnInsert: relative },
        {
          upsert: true,
          ignoreUndefined: true,
          writeConcern: { w: 'majority' },
          collation: { locale: 'simple' },
        },
      );
      created = result.upsertedCount === 1;
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000)
        throw new ServiceUnavailableException(
          'Manual relative outcome could not be confirmed; retry with the same Idempotency-Key',
        );
    }
    const record = await this.find(relative.animalId, relative._id);
    if (!record)
      throw new ServiceUnavailableException(
        'Manual relative outcome could not be confirmed; retry with the same Idempotency-Key',
      );
    return { record, created };
  }

  async replacePhoto(
    animalId: string,
    id: string,
    expectedRevision: string,
    photo: ManualRelativePhoto,
  ): Promise<boolean> {
    try {
      const result = await this.collection().updateOne(
        {
          animalId,
          _id: id,
          ...(expectedRevision === NO_MANUAL_PHOTO
            ? { photo: { $exists: false } }
            : { 'photo.revision': expectedRevision }),
        },
        { $set: { photo } },
        { writeConcern: { w: 'majority' }, collation: { locale: 'simple' } },
      );
      return result.modifiedCount === 1;
    } catch {
      throw new ServiceUnavailableException(
        'Photo update could not be confirmed; retry with the same Idempotency-Key',
      );
    }
  }

  private collection() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException('Genealogy storage is unavailable');
    return this.connection.db.collection<ManualRelativeRecord>(
      manualRelatives.name,
    );
  }
}
