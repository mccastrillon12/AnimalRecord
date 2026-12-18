import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type ClientSession, type Connection, type mongo } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { v5 as uuidV5 } from 'uuid';
import type { FlowCollection } from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import type { ArchiveDefinition } from '../../animal-transfer/domain/ownership-archive';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  DEFAULT_WEIGHT_PREFERENCES,
  type WeightPreferences,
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
const history: FlowCollection = {
  name: 'animal_weight_period_history',
  management: 'OWNED',
  indexes: [
    {
      id: 'ANIMAL_WEIGHT_HISTORY_BY_DATE',
      key: { periodId: 1, date: -1, createdAt: -1, _id: -1 },
    },
  ],
};

const order = { date: -1, createdAt: -1, _id: -1 } as const;
const active = { removedAt: { $exists: false } } as const;
const read = { collation: { locale: 'simple' }, maxTimeMS: 5_000 } as const;
const majority = {
  ...read,
  readPreference: 'primary',
  readConcern: { level: 'majority' },
} as const;
const transactionOptions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
} as const;

type WeightRow = WeightMeasurement & {
  _id: string;
  animalId: string;
  source: 'INITIAL' | 'MANUAL' | 'CLINICAL_HISTORY' | 'DEWORMING';
  createdAt: string;
  version: number;
  removedAt?: string;
  original?: WeightMeasurement;
  sourceDocumentId?: string;
  sourceDewormingRecordId?: string;
  periodId?: string;
};

type ImportedWeightSource =
  | { source: 'CLINICAL_HISTORY'; sourceDocumentId: string }
  | { source: 'DEWORMING'; sourceDewormingRecordId: string };

type WeightCut = {
  _id: string;
  animalId: string;
  ownerId: string;
  archiveId: string;
  capturedAt: string;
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

type ExportedWeight = ReturnType<typeof view> & { deltaKg: number | null };

function variation(weightKg: number, previous?: WeightRow | null) {
  return previous
    ? Number((weightKg - previous.weightKg).toPrecision(12))
    : null;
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
      [storage.name, history.name],
      this.logger,
      'animal-weight',
      [storage, history],
    );
  }

  async list(animalId: string, page: WeightPage) {
    return this.connection.transaction(
      async (session) => ({
        animalId,
        ...(await this.readPage(this.rows(), { animalId, ...active }, page, {
          ...read,
          session,
        })),
      }),
      transactionOptions,
    );
  }

  private async readPage(
    collection: mongo.Collection<WeightRow>,
    filter: mongo.Filter<WeightRow>,
    page: WeightPage,
    options: mongo.FindOptions,
  ) {
    const rows = await collection
      .find(
        {
          ...filter,
          ...((page.from || page.to) && {
            date: {
              ...(page.from && { $gte: page.from }),
              ...(page.to && { $lt: page.to }),
            },
          }),
          ...(page.after && { $or: olderThan(page.after) }),
        },
        options,
      )
      .sort(order)
      .limit(page.limit + 1)
      .toArray();
    const selected = rows.slice(0, page.limit);
    const tail = selected.at(-1);
    const predecessor =
      rows[page.limit] ??
      (tail &&
        (await collection.findOne(
          { ...filter, $or: olderThan(cursorOf(tail)) },
          { ...options, sort: order },
        )));
    const latest = await collection.findOne(filter, {
      ...options,
      sort: order,
    });
    return {
      currentWeightKg: latest?.weightKg ?? null,
      items: selected.map((row, index) => {
        const previous = selected[index + 1] ?? predecessor;
        return {
          ...view(row),
          deltaKg: variation(row.weightKg, previous),
        };
      }),
      ...(rows.length > page.limit && tail && { after: cursorOf(tail) }),
    };
  }

  exportHistory<T>(
    animalId: string,
    writer: (records: AsyncIterable<ExportedWeight>) => Promise<T>,
  ): Promise<T> {
    return this.connection.transaction(
      (session) => writer(this.exportMeasurements(animalId, session)),
      transactionOptions,
    );
  }

  private async *exportMeasurements(animalId: string, session: ClientSession) {
    const rows = this.rows()
      .find({ animalId, ...active }, { ...read, session })
      .sort({ date: 1, createdAt: 1, _id: 1 });
    let previous: WeightRow | undefined;
    for await (const row of rows) {
      yield { ...view(row), deltaKg: variation(row.weightKg, previous) };
      previous = row;
    }
  }

  async captureForPeriod(
    archive: ArchiveDefinition,
    capturedAt: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw new ConflictError(
        'Weight history requires the ownership transaction',
      );

    const historyRows = this.db().collection<WeightRow>(history.name);
    const { periodId, animalId, ownerId, id: archiveId } = archive;
    await this.db().collection<WeightCut>(history.name).insertOne(
      {
        _id: periodId,
        animalId,
        ownerId,
        archiveId,
        capturedAt,
      },
      { session },
    );

    let batch: WeightRow[] = [];
    for await (const row of this.rows().find(
      { animalId, ...active },
      { ...read, session },
    )) {
      const { id, ...measurement } = view(row);
      batch.push({
        ...measurement,
        _id: `${periodId}:${id}`,
        periodId,
        animalId,
        createdAt: row.createdAt,
      });
      if (batch.length === 100) {
        await historyRows.insertMany(batch, { session });
        batch = [];
      }
    }
    if (batch.length) await historyRows.insertMany(batch, { session });
  }

  async historical(ownerId: string, periodId: string, page: WeightPage) {
    const cut = await this.db()
      .collection<WeightCut>(history.name)
      .findOne({ _id: periodId, ownerId }, majority);
    const closed =
      cut &&
      (await this.db()
        .collection('animal_ownership_periods')
        .findOne(
          {
            id: periodId,
            ownerId,
            animalId: cut.animalId,
            archiveId: cut.archiveId,
            endedAt: cut.capturedAt,
            status: 'CLOSED',
          },
          { ...majority, projection: { _id: 1 } },
        ));
    if (!cut || !closed)
      throw new ResourceNotFoundError(
        'Historical weight measurements were not found',
      );

    const prefix = `${periodId}:`;
    const { items, currentWeightKg, after } = await this.readPage(
      this.db().collection<WeightRow>(history.name),
      { periodId },
      {
        ...page,
        after: page.after && { ...page.after, id: prefix + page.after.id },
      },
      majority,
    );
    return {
      animalId: cut.animalId,
      periodId,
      capturedAt: cut.capturedAt,
      readOnly: true,
      currentWeightKg,
      items: items.map((item) => ({
        ...item,
        id: item.id.slice(prefix.length),
      })),
      ...(after && { after: { ...after, id: after.id.slice(prefix.length) } }),
    };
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

  async clinical(
    animalId: string,
    ownerId: string,
    documentId: string,
    measurement: WeightMeasurement,
    acceptedAt: string,
    session: ClientSession,
    connection: Connection,
  ): Promise<void> {
    if (this.connection !== connection || !session.inTransaction())
      throw new ConflictError(
        'Clinical weight requires the document transaction',
      );
    await this.importMeasurement(
      animalId,
      ownerId,
      uuidV5(
        JSON.stringify(['clinical-weight', animalId, documentId]),
        uuidV5.URL,
      ),
      { source: 'CLINICAL_HISTORY', sourceDocumentId: documentId },
      measurement,
      acceptedAt,
      session,
    );
  }

  async deworming(
    animalId: string,
    ownerId: string,
    recordId: string,
    measurement: WeightMeasurement,
    createdAt: string,
    session: ClientSession,
    connection: Connection,
  ): Promise<void> {
    if (this.connection !== connection || !session.inTransaction())
      throw new ConflictError(
        'Deworming weight requires the record transaction',
      );
    await this.importMeasurement(
      animalId,
      ownerId,
      uuidV5(
        JSON.stringify(['deworming-weight', animalId, recordId]),
        uuidV5.URL,
      ),
      { source: 'DEWORMING', sourceDewormingRecordId: recordId },
      measurement,
      createdAt,
      session,
    );
  }

  private async importMeasurement(
    animalId: string,
    ownerId: string,
    _id: string,
    origin: ImportedWeightSource,
    measurement: WeightMeasurement,
    createdAt: string,
    session: ClientSession,
  ) {
    await this.lockAnimal(animalId, ownerId, session);
    const result = await this.rows().updateOne(
      { _id, animalId },
      {
        $setOnInsert: {
          ...origin,
          createdAt,
          version: 1,
          ...measurement,
        },
      },
      { session, upsert: true },
    );
    if (result.upsertedCount)
      await this.syncCurrent(animalId, ownerId, session);
  }

  async preferences(userId: string): Promise<WeightPreferences> {
    const user = await this.db()
      .collection<{
        id: string;
        weightPreferences?: WeightPreferences;
      }>('users')
      .findOne(
        { id: userId },
        {
          ...majority,
          projection: { _id: 0, weightPreferences: 1 },
        },
      );
    if (!user) throw new ResourceNotFoundError('User was not found');
    return user.weightPreferences ?? DEFAULT_WEIGHT_PREFERENCES;
  }

  async setPreferences(
    userId: string,
    weightPreferences: WeightPreferences,
  ): Promise<WeightPreferences> {
    const updated = await this.db()
      .collection('users')
      .updateOne(
        { id: userId },
        { $set: { weightPreferences } },
        { writeConcern: { w: 'majority' } },
      );
    if (updated.matchedCount !== 1)
      throw new ResourceNotFoundError('User was not found');
    return weightPreferences;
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
    return this.db().collection<WeightRow>(storage.name);
  }

  private db() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException(
        'Animal weight storage is unavailable',
      );
    return this.connection.db;
  }
}
