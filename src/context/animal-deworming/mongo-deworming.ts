import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection } from 'mongoose';
import { v5 as uuidV5 } from 'uuid';
import { AwsManualPhotoStorage } from '../animal-genealogy/infrastructure/aws-manual-photo-storage';
import {
  NO_MANUAL_PHOTO,
  type ManualPhotoCopyTarget,
} from '../animal-genealogy/domain/manual-relative-photo';
import type { ArchiveDefinition } from '../animal-transfer/domain/ownership-archive';
import type { FlowCollection } from '../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { weightInPounds } from '../animal-weight/domain/animal-weight-measurement';
import { MongoAnimalWeights } from '../animal-weight/infrastructure/mongo-animal-weights';
import { MongoCalendarEvents } from '../calendar/infrastructure/mongo-calendar-events';
import { vaccinationNoticeDay } from '../medical-document/domain/vaccination-reminder-settings';
import {
  DEWORMING_REMINDER_NOTICE,
  type NotificationRecord,
} from '../notification/domain/notification';
import {
  DEWORMING_PUSH_PROTOCOL,
  type PushOutbox,
} from '../notification/domain/notification-push';
import { ConflictError } from '../shared/domain/errors/ConflictError';
import { ResourceNotFoundError } from '../shared/domain/errors/ResourceNotFoundError';
import { InvalidArgumentError } from '../shared/domain/errors/InvalidArgumentError';
import { DEWORMING_TYPES } from '../catalogs/domain/deworming-product-type';
import {
  dewormingLabelKey,
  type DewormingFields,
  type DewormingLabel,
  type LabelInput,
} from './deworming-record';

const records: FlowCollection = {
  name: 'animal_deworming_records',
  management: 'OWNED',
  indexes: [
    {
      id: 'DEWORMING_BY_DATE',
      key: { animalId: 1, ownerId: 1, appliedOn: -1, createdAt: -1, id: -1 },
    },
    {
      id: 'DEWORMING_BY_TYPE',
      key: {
        animalId: 1,
        ownerId: 1,
        type: 1,
        appliedOn: -1,
        createdAt: -1,
        id: -1,
      },
    },
    { id: 'DEWORMING_DUE_DAYS', key: { dueDays: 1, _id: 1 } },
    {
      id: 'DEWORMING_CALENDAR_BACKFILL',
      key: { deletedAt: 1, _id: 1, nextDoseDate: 1 },
    },
  ],
};
const history: FlowCollection = {
  name: 'animal_deworming_period_history',
  management: 'OWNED',
  indexes: [
    {
      id: 'DEWORMING_HISTORY_BY_DATE',
      key: { periodId: 1, appliedOn: -1, createdAt: -1, id: -1 },
    },
  ],
};
const read = {
  collation: { locale: 'simple' },
  maxTimeMS: 5000,
  readPreference: 'primary',
  readConcern: { level: 'majority' },
} as const;
const write = { writeConcern: { w: 'majority' } } as const;
const transactionOptions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  ...write,
} as const;
const order = { appliedOn: -1, createdAt: -1, id: -1 } as const;
const reminderTypeLabels = {
  INTERNAL: 'interna',
  EXTERNAL: 'externa',
  MIXED: 'mixta',
} as const;
const visible = { deletedAt: null };
const editWindowMs = 48 * 60 * 60 * 1000;
const canEditAt = (createdAt: string, at: number) =>
  at < Date.parse(createdAt) + editWindowMs;
const missing = () =>
  new ResourceNotFoundError('Deworming record was not found');
const changed = () =>
  new ConflictError('The deworming record changed. Reload it before editing.');

type Row = DewormingFields & {
  _id: string;
  id: string;
  animalId: string;
  ownerId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  original: string;
  label: DewormingLabel | null;
  reminderFrom: string;
  calendarManaged?: boolean;
  periodId?: string;
  deletedAt?: string | null;
};

type Cut = {
  archiveId: string;
  rows: {
    source: Row;
    historicalLabel: DewormingLabel | null;
    recipientLabel: DewormingLabel | null;
  }[];
};

function view(row: Row) {
  const {
    id,
    animalId,
    version,
    appliedOn,
    type,
    weightKg = null,
    brand,
    productType,
    manufacturer,
    dose,
    notes,
    label,
    nextDoseDate,
    reminderDays,
    periodId,
    createdAt,
    updatedAt,
  } = row;
  return {
    id,
    animalId,
    version,
    appliedOn,
    type,
    weightKg,
    weightLb: weightKg === null ? null : weightInPounds(weightKg),
    brand,
    productTypeId: productType?.id ?? null,
    productTypeName: productType?.name ?? null,
    manufacturer,
    dose,
    notes,
    hasLabel: label !== null,
    nextDoseDate,
    reminderDays,
    readOnly: periodId !== undefined,
    canEdit: periodId === undefined && canEditAt(createdAt, Date.now()),
    canDelete: periodId === undefined,
    createdAt,
    updatedAt,
  };
}

@Injectable()
export class MongoDeworming implements OnModuleInit {
  private readonly logger = new Logger(MongoDeworming.name);
  private prepared = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly images: AwsManualPhotoStorage,
    private readonly weights: MongoAnimalWeights,
    private readonly calendar?: MongoCalendarEvents,
  ) {}

  async onModuleInit() {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [records.name, history.name],
      this.logger,
      'animal-deworming',
      [records, history],
    );
  }

  private db() {
    if (!this.connection.db || !this.prepared)
      throw new ServiceUnavailableException('Deworming storage is unavailable');
    return this.connection.db;
  }

  private rows(historical = false) {
    return this.db().collection<Row>(historical ? history.name : records.name);
  }

  async list(
    scope: { animalId: string; ownerId: string; periodId?: string },
    limit: number,
    before?: string,
  ) {
    const rows = this.rows(scope.periodId !== undefined);
    const previous = before
      ? await rows.findOne({ ...scope, id: before }, read)
      : null;
    if (before && !previous) throw missing();
    const older = previous && {
      $or: [
        { appliedOn: { $lt: previous.appliedOn } },
        {
          appliedOn: previous.appliedOn,
          createdAt: { $lt: previous.createdAt },
        },
        {
          appliedOn: previous.appliedOn,
          createdAt: previous.createdAt,
          id: { $lt: previous.id },
        },
      ],
    };
    const page = await rows
      .find({ ...scope, ...visible, ...older }, read)
      .sort(order)
      .limit(limit + 1)
      .toArray();
    const items = page.slice(0, limit).map(view);
    return {
      items,
      nextCursor: page.length > limit ? items[items.length - 1].id : null,
    };
  }

  async current(animalId: string, ownerId: string) {
    const [internal, external, mixed] = await Promise.all(
      DEWORMING_TYPES.map((type) =>
        this.rows().findOne(
          { animalId, ownerId, type, ...visible },
          { ...read, sort: order },
        ),
      ),
    );
    return {
      internal: internal ? view(internal) : null,
      external: external ? view(external) : null,
      mixed: mixed ? view(mixed) : null,
    };
  }

  async historicalScope(periodId: string, ownerId: string) {
    const period = await this.db()
      .collection<{ id: string; animalId: string; archiveId: string }>(
        'animal_ownership_periods',
      )
      .findOne(
        {
          id: periodId,
          ownerId,
          status: 'CLOSED',
          archiveId: { $type: 'string' },
        },
        read,
      );
    if (!period) throw missing();
    return {
      animalId: period.animalId,
      periodId,
      ownerId,
      archiveId: period.archiveId,
    };
  }

  private async find(
    scope: { animalId: string; ownerId: string; periodId?: string },
    id: string,
  ) {
    const row = await this.rows(scope.periodId !== undefined).findOne(
      { ...scope, id, ...visible },
      read,
    );
    if (!row) throw missing();
    return row;
  }

  async detail(
    scope: { animalId: string; ownerId: string; periodId?: string },
    id: string,
  ) {
    return view(await this.find(scope, id));
  }

  async download(
    scope: { animalId: string; ownerId: string; periodId?: string },
    id: string,
    archiveId?: string,
  ) {
    const { label } = await this.find(scope, id);
    if (!label)
      throw new ResourceNotFoundError('Deworming label was not found');
    return this.images.download(
      dewormingLabelKey(scope.animalId, id, label, archiveId),
      label.versionId,
    );
  }

  private async upload(
    animalId: string,
    ownerId: string,
    id: string,
    version: number,
    file: LabelInput,
  ) {
    const { buffer, checksum, contentType } = file;
    const label = {
      ownerId,
      checksum,
      contentType,
      size: buffer.length,
      revision: uuidV5(
        JSON.stringify(['deworming-label', id, version, checksum, contentType]),
        uuidV5.URL,
      ),
      expectedRevision: NO_MANUAL_PHOTO,
      versionId: '',
    };
    label.versionId = await this.images.write(
      dewormingLabelKey(animalId, id, label),
      buffer,
      label,
    );
    return label;
  }

  async create(
    animalId: string,
    ownerId: string,
    key: string,
    fields: DewormingFields,
    at: string,
    file?: LabelInput,
  ) {
    const id = uuidV5(
      JSON.stringify(['deworming', animalId, ownerId, key.toLowerCase()]),
      uuidV5.URL,
    );
    const { productType, ...input } = fields;
    const original = JSON.stringify([
      productType ? { ...input, productTypeId: productType.id } : input,
      file?.checksum,
      file?.contentType,
    ]);
    const rows = this.rows();
    const existing = await rows.findOne({ _id: id }, read);
    if (existing) {
      if (existing.ownerId !== ownerId || existing.original !== original)
        throw new ConflictError(
          'Idempotency-Key is already used for another deworming record',
        );
      if (existing.deletedAt) throw missing();
      return { created: false, record: view(existing) };
    }
    const label = file
      ? await this.upload(animalId, ownerId, id, 1, file)
      : null;
    return this.connection.transaction(async (session) => {
      const saved = await rows.findOneAndUpdate(
        { _id: id },
        {
          $setOnInsert: {
            _id: id,
            id,
            animalId,
            ownerId,
            original,
            ...fields,
            version: 1,
            createdAt: at,
            updatedAt: at,
            reminderFrom: '',
            label,
          },
        },
        {
          session,
          upsert: true,
          returnDocument: 'after',
          includeResultMetadata: true,
        },
      );
      if (
        !saved.value ||
        saved.value.ownerId !== ownerId ||
        saved.value.original !== original
      )
        throw new ConflictError(
          'Idempotency-Key is already used for another deworming record',
        );
      if (saved.value.deletedAt) throw missing();
      const created = !saved.lastErrorObject?.updatedExisting;
      if (created) await this.calendar?.syncDeworming(saved.value, session);
      if (created && fields.weightKg !== null)
        await this.weights.deworming(
          animalId,
          ownerId,
          id,
          { date: fields.appliedOn, weightKg: fields.weightKg },
          at,
          session,
          this.connection,
        );
      return { created, record: view(saved.value) };
    }, transactionOptions);
  }

  async update(
    animalId: string,
    ownerId: string,
    id: string,
    version: number,
    fields: DewormingFields,
    at: string,
    removeLabel: boolean,
    file?: LabelInput,
  ) {
    const current = await this.find({ animalId, ownerId }, id);
    if (current.version !== version) throw changed();
    if (!canEditAt(current.createdAt, Date.parse(at)))
      throw new ConflictError('DEWORMING_EDIT_WINDOW_EXPIRED');
    if (
      fields.type !== current.type &&
      current.productType &&
      !fields.productType
    )
      throw new InvalidArgumentError(
        'Select a product type for the new deworming type',
      );
    const label = file
      ? await this.upload(animalId, ownerId, id, version + 1, file)
      : removeLabel
        ? null
        : current.label;
    return this.connection.transaction(async (session) => {
      const row = await this.rows().findOneAndUpdate(
        { _id: id, animalId, ownerId, version, ...visible },
        { $set: { ...fields, label, updatedAt: at }, $inc: { version: 1 } },
        { session, returnDocument: 'after' },
      );
      if (!row) throw changed();
      await this.calendar?.syncDeworming(row, session);
      return view(row);
    }, transactionOptions);
  }

  async remove(
    animalId: string,
    ownerId: string,
    id: string,
    version: number,
    at: string,
  ) {
    const owned = { _id: id, animalId, ownerId };
    const current = await this.rows().findOne(owned, read);
    if (!current) throw missing();
    if (current.deletedAt) return;
    if (current.version !== version) throw changed();
    const result = await this.connection.transaction(async (session) => {
      const saved = await this.rows().updateOne(
        { ...owned, version, ...visible },
        {
          $set: { deletedAt: at, updatedAt: at, dueDays: [], reminderDays: [] },
          $inc: { version: 1 },
        },
        { session },
      );
      if (saved.matchedCount)
        await this.calendar?.syncDeworming(
          { ...current, deletedAt: at },
          session,
        );
      return saved;
    }, transactionOptions);
    if (result.matchedCount) return;
    const latest = await this.rows().findOne(owned, read);
    if (!latest?.deletedAt) throw changed();
  }

  async prepareTransfer(
    archive: ArchiveDefinition,
    target: ManualPhotoCopyTarget,
  ): Promise<Cut> {
    const { id: archiveId, animalId, ownerId, recipientId } = archive;
    const rows: Cut['rows'] = [];
    for await (const source of this.rows().find(
      { animalId, ownerId, ...visible },
      read,
    )) {
      const { id, label } = source;
      if (!label) {
        rows.push({ source, historicalLabel: null, recipientLabel: null });
        continue;
      }
      if (label.ownerId !== ownerId)
        throw new ConflictError(
          'The label belongs to another ownership period',
        );
      const recipientLabel = {
        ...label,
        ownerId: recipientId,
        expectedRevision: NO_MANUAL_PHOTO,
        revision: uuidV5(
          JSON.stringify([
            'deworming-label-transfer',
            archiveId,
            id,
            label.revision,
          ]),
          uuidV5.URL,
        ),
      };
      const [historicalVersion, recipientVersion] =
        await this.images.copyForTransfer(
          dewormingLabelKey(animalId, id, label),
          label,
          [
            dewormingLabelKey(animalId, id, label, archiveId),
            dewormingLabelKey(animalId, id, recipientLabel),
          ],
          target,
        );
      rows.push({
        source,
        historicalLabel: { ...label, versionId: historicalVersion },
        recipientLabel: { ...recipientLabel, versionId: recipientVersion },
      });
    }
    return { archiveId, rows };
  }

  async commitTransfer(
    cut: Cut,
    archive: ArchiveDefinition,
    at: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (
      connection !== this.connection ||
      !session.inTransaction() ||
      cut.archiveId !== archive.id
    )
      throw new ConflictError(
        'Deworming history requires the ownership transaction',
      );
    const { animalId, ownerId, recipientId, periodId } = archive;
    const active = this.rows();
    if (
      (await active.countDocuments({ animalId, ...visible }, { session })) !==
      cut.rows.length
    )
      throw new ConflictError('Deworming records changed during the transfer');
    for (const { source, historicalLabel, recipientLabel } of cut.rows) {
      const match = {
        _id: source.id,
        animalId,
        ownerId,
        version: source.version,
        ...visible,
      };
      const updated = await active.updateOne(
        match,
        {
          $set: {
            ownerId: recipientId,
            label: recipientLabel,
            reminderFrom: at,
          },
          $inc: { version: 1 },
        },
        { session },
      );
      if (updated.matchedCount !== 1)
        throw new ConflictError(
          'Deworming records changed during the transfer',
        );
      await this.rows(true).insertOne(
        {
          ...source,
          _id: `${periodId}:${source.id}`,
          periodId,
          label: historicalLabel,
        },
        { session },
      );
    }
  }

  async dueRecords(day: string, limit: number, after?: string) {
    const rows = await this.rows()
      .find(
        {
          ...visible,
          calendarManaged: { $ne: true },
          dueDays: day,
          ...(after && { _id: { $gt: after } }),
        },
        { ...read, projection: { _id: 1 } },
      )
      .sort({ _id: 1 })
      .limit(limit)
      .toArray();
    return rows.map((row) => row._id);
  }

  private reminderId(row: Row, day: string) {
    if (
      row.deletedAt ||
      row.calendarManaged ||
      !row.nextDoseDate ||
      !row.dueDays.includes(day) ||
      `${day}T14:00:00.000Z` <= row.reminderFrom
    )
      return null;
    return uuidV5(
      JSON.stringify(['deworming-reminder', row.id, row.nextDoseDate, day]),
      uuidV5.URL,
    );
  }

  private async activeAnimal(row: Row, session: ClientSession) {
    return this.db()
      .collection<{ name: string }>('animals')
      .findOne(
        { id: row.animalId, ownerId: row.ownerId, isActive: { $ne: false } },
        { session, projection: { name: 1 } },
      );
  }

  private async fence(row: Row, session: ClientSession) {
    const result = await this.rows().updateOne(
      { _id: row._id, ownerId: row.ownerId, version: row.version, ...visible },
      { $inc: { pushFence: 1 } },
      { session },
    );
    return result.modifiedCount === 1;
  }

  async publishDue(id: string, now: Date) {
    const day = vaccinationNoticeDay(now);
    if (!day) return;
    await this.connection.transaction(
      async (session) => {
        const row = await this.rows().findOne({ _id: id }, { session });
        const noticeId = row && this.reminderId(row, day);
        if (!row || !noticeId) return;
        const notices =
          this.db().collection<NotificationRecord>('notifications');
        if (
          await notices.findOne(
            { _id: noticeId },
            { session, projection: { _id: 1 } },
          )
        )
          return;
        const animal = await this.activeAnimal(row, session);
        if (!animal || !(await this.fence(row, session))) return;
        const createdAt = now.toISOString();
        const kind = reminderTypeLabels[row.type];
        await notices.insertOne(
          {
            _id: noticeId,
            userId: row.ownerId,
            animalId: row.animalId,
            dewormingRecordId: row.id,
            type: DEWORMING_REMINDER_NOTICE,
            itemIds: [],
            title: 'Recordatorio de desparasitación',
            text: `Próxima desparasitación ${kind} de ${animal.name}: ${row.nextDoseDate}.`,
            createdAt,
          },
          { session },
        );
        await this.db().collection<PushOutbox>('notification_outbox').insertOne(
          {
            _id: noticeId,
            notificationId: noticeId,
            userId: row.ownerId,
            status: 'PENDING',
            attempts: 0,
            revision: 0,
            pushProtocol: DEWORMING_PUSH_PROTOCOL,
            createdAt,
          },
          { session },
        );
      },
      {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        ...write,
      },
    );
  }

  async fencePush(
    notice: NotificationRecord,
    at: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw new ConflictError(
        'Deworming push requires the notification transaction',
      );
    const day = vaccinationNoticeDay(new Date(at));
    if (!day || !notice.dewormingRecordId) return false;
    const row = await this.rows().findOne(
      {
        _id: notice.dewormingRecordId,
        ownerId: notice.userId,
        animalId: notice.animalId,
      },
      { session },
    );
    return (
      !!row &&
      this.reminderId(row, day) === notice._id &&
      !!(await this.activeAnimal(row, session)) &&
      (await this.fence(row, session))
    );
  }
}
