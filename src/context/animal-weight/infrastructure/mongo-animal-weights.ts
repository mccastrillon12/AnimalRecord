import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type ClientSession, type Connection } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { v5 as uuidV5 } from 'uuid';
import type { FlowCollection } from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  weightDate,
  weightMeasurement,
  type WeightMeasurement,
} from '../domain/animal-weight-measurement';

const storage: FlowCollection = {
  name: 'animal_weight_measurements',
  management: 'OWNED',
  indexes: [
    {
      id: 'ANIMAL_WEIGHTS_BY_DATE',
      key: { animalId: 1, date: -1, createdAt: -1, _id: -1 },
    },
  ],
};

const order = { date: -1, createdAt: -1, _id: -1 } as const;
const active = { removedAt: { $exists: false } } as const;
const read = { collation: { locale: 'simple' }, maxTimeMS: 5_000 } as const;
const transactionOptions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
} as const;

type WeightRow = WeightMeasurement & {
  _id: string;
  animalId: string;
  source: 'INITIAL' | 'MANUAL';
  createdAt: string;
  version: number;
  removedAt?: string;
  original?: WeightMeasurement;
};

export type WeightCursor = { date: string; createdAt: string; id: string };
type WeightPage = {
  from?: string;
  to?: string;
  limit: number;
  after?: WeightCursor;
};

function olderThan({ date, createdAt, id }: WeightCursor) {
  return [
    { date: { $lt: date } },
    { date, createdAt: { $lt: createdAt } },
    { date, createdAt, _id: { $lt: id } },
  ];
}

function cursorOf(row: WeightRow): WeightCursor {
  return { date: row.date, createdAt: row.createdAt, id: row._id };
}

function view({ _id, date, weightKg, source, version }: WeightRow) {
  return { id: _id, date, weightKg, source, version };
}

const missing = () =>
  new ResourceNotFoundError('Weight measurement was not found');
const changed = () =>
  new ConflictError(
    'The weight measurement changed. Reload it before editing.',
  );

@Injectable()
export class MongoAnimalWeights implements OnModuleInit {
  private readonly logger = new Logger(MongoAnimalWeights.name);
  private prepared = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit() {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [storage.name],
      this.logger,
      'animal-weight',
      [storage],
    );
  }

  async list(animalId: string, page: WeightPage) {
    return this.connection.transaction(async (session) => {
      const rows = await this.rows()
        .find(
          {
            animalId,
            ...active,
            ...((page.from || page.to) && {
              date: {
                ...(page.from && { $gte: page.from }),
                ...(page.to && { $lt: page.to }),
              },
            }),
            ...(page.after && { $or: olderThan(page.after) }),
          },
          { ...read, session },
        )
        .sort(order)
        .limit(page.limit + 1)
        .toArray();
      const selected = rows.slice(0, page.limit);
      const tail = selected.at(-1);
      const predecessor =
        rows[page.limit] ??
        (tail &&
          (await this.rows().findOne(
            { animalId, ...active, $or: olderThan(cursorOf(tail)) },
            { ...read, session, sort: order },
          )));
      const latest = await this.latest(animalId, session);
      return {
        animalId,
        currentWeightKg: latest?.weightKg ?? null,
        items: selected.map((row, index) => {
          const previous = selected[index + 1] ?? predecessor;
          return {
            ...view(row),
            deltaKg: previous
              ? Number((row.weightKg - previous.weightKg).toPrecision(12))
              : null,
          };
        }),
        ...(rows.length > page.limit && tail && { after: cursorOf(tail) }),
      };
    }, transactionOptions);
  }

  async initial(
    animalId: string,
    weightKg: number,
    createdAt: string,
    session: ClientSession,
  ) {
    const at = new Date(createdAt);
    const measurement = weightMeasurement(weightDate(at), weightKg, 'KG', at);
    await this.rows().insertOne(
      {
        _id: uuidV5(JSON.stringify(['initial-weight', animalId]), uuidV5.URL),
        animalId,
        source: 'INITIAL',
        createdAt,
        version: 1,
        ...measurement,
      },
      { session },
    );
  }

  async profileMeasurement(
    animalId: string,
    weightKg: number,
    at: Date,
    session: ClientSession,
  ) {
    const measurement = weightMeasurement(weightDate(at), weightKg, 'KG', at);
    await this.rows().insertOne(
      {
        _id: randomUUID(),
        animalId,
        source: 'MANUAL',
        createdAt: at.toISOString(),
        version: 1,
        ...measurement,
      },
      { session },
    );
    return (await this.latest(animalId, session))?.weightKg ?? weightKg;
  }

  create(
    animalId: string,
    actorId: string,
    key: string,
    measurement: WeightMeasurement,
    at: Date,
  ) {
    const _id = uuidV5(
      JSON.stringify(['manual-weight', animalId, actorId, key.toLowerCase()]),
      uuidV5.URL,
    );
    return this.connection.transaction(async (session) => {
      const existing = await this.rows().findOne(
        { _id, animalId },
        { ...read, session },
      );
      if (existing) {
        if (
          existing.original?.date !== measurement.date ||
          existing.original.weightKg !== measurement.weightKg
        )
          throw new ConflictError(
            'Idempotency-Key is already used for another weight measurement',
          );
        if (existing.removedAt) throw missing();
        return { created: false, measurement: view(existing) };
      }
      await this.lockAnimal(animalId, actorId, session);
      const row: WeightRow = {
        _id,
        animalId,
        source: 'MANUAL',
        version: 1,
        createdAt: at.toISOString(),
        ...measurement,
        original: measurement,
      };
      await this.rows().insertOne(row, { session });
      await this.syncCurrent(animalId, actorId, session);
      return { created: true, measurement: view(row) };
    }, transactionOptions);
  }

  update(
    animalId: string,
    actorId: string,
    id: string,
    version: number,
    measurement: WeightMeasurement,
  ) {
    return this.connection.transaction(async (session) => {
      await this.lockAnimal(animalId, actorId, session);
      const row = await this.rows().findOneAndUpdate(
        { _id: id, animalId, version, ...active },
        { $set: measurement, $inc: { version: 1 } },
        { ...read, session, returnDocument: 'after' },
      );
      if (!row) {
        if (
          !(await this.rows().findOne(
            { _id: id, animalId, ...active },
            { ...read, session },
          ))
        )
          throw missing();
        throw changed();
      }
      await this.syncCurrent(animalId, actorId, session);
      return view(row);
    }, transactionOptions);
  }

  remove(
    animalId: string,
    actorId: string,
    id: string,
    version: number,
    at: Date,
  ) {
    return this.connection.transaction(async (session) => {
      const existing = await this.rows().findOne(
        { _id: id, animalId },
        { ...read, session },
      );
      if (!existing) throw missing();
      if (existing.removedAt) return;
      if (existing.version !== version) throw changed();
      await this.lockAnimal(animalId, actorId, session);
      await this.rows().updateOne(
        { _id: id, animalId, version, ...active },
        { $set: { removedAt: at.toISOString() }, $inc: { version: 1 } },
        { session },
      );
      await this.syncCurrent(animalId, actorId, session);
    }, transactionOptions);
  }

  private latest(animalId: string, session: ClientSession) {
    return this.rows().findOne(
      { animalId, ...active },
      { ...read, session, sort: order },
    );
  }

  private async syncCurrent(
    animalId: string,
    actorId: string,
    session: ClientSession,
  ) {
    const latest = await this.latest(animalId, session);
    await this.connection.db!.collection('animals').updateOne(
      { id: animalId, ownerId: actorId },
      {
        $set: {
          updatedAt: new Date().toISOString(),
          ...(latest && { weight: latest.weightKg }),
        },
        ...(!latest && { $unset: { weight: '' } }),
      },
      { session },
    );
  }

  private async lockAnimal(
    animalId: string,
    actorId: string,
    session: ClientSession,
  ) {
    // Serialize history changes on the animal before writing a measurement or its projection.
    const result = await this.connection
      .db!.collection('animals')
      .updateOne(
        { id: animalId, ownerId: actorId },
        { $inc: { weightHistoryRevision: 1 } },
        { session },
      );
    if (result.matchedCount !== 1)
      throw new ConflictError('The animal changed owner');
  }

  private rows() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException(
        'Animal weight storage is unavailable',
      );
    return this.connection.db.collection<WeightRow>(storage.name);
  }
}
