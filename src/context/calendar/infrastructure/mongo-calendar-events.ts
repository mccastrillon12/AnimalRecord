import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { mongo, type ClientSession, type Connection } from 'mongoose';
import { createHash } from 'node:crypto';
import { v5 as uuidV5 } from 'uuid';
import type { ArchiveDefinition } from '../../animal-transfer/domain/ownership-archive';
import {
  FLOW_REQUIREMENTS,
  type FlowCollection,
} from '../../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import {
  CALENDAR_REMINDER_NOTICE,
  type NotificationRecord,
} from '../../notification/domain/notification';
import {
  CALENDAR_PUSH_PROTOCOL,
  type PushOutbox,
} from '../../notification/domain/notification-push';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import {
  MedicalDocumentStatus,
  MedicalDocumentType,
  type MedicalDocumentPrimitiveType,
} from '../../medical-document/domain/medical-document';
import {
  doseFields,
  vaccinationDoses,
  previousDoseNoticeId,
  type CalendarDose,
  type CalendarDoseSource,
} from '../domain/calendar-dose';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  calendarReminderJobs,
  type CalendarEventFields,
  type CalendarReminderJob,
  type calendarRange,
} from '../domain/calendar-event';

const events: FlowCollection = {
  name: 'calendar_events',
  management: 'OWNED',
  indexes: [
    {
      id: 'CALENDAR_EVENTS_BY_START',
      key: { ownerId: 1, startsAt: 1, _id: 1 },
    },
    {
      id: 'CALENDAR_ALL_DAY_BY_DATE',
      key: { ownerId: 1, allDay: 1, startDate: 1 },
    },
    {
      id: 'CALENDAR_REMINDERS_DUE',
      key: { nextReminderAt: 1, _id: 1 },
      sparse: true,
    },
    {
      id: 'CALENDAR_EVENTS_FOR_TRANSFER',
      key: { ownerId: 1, 'associations.animalId': 1, startsAt: 1 },
    },
    {
      id: 'CALENDAR_DOSE_SOURCE',
      key: { 'source.documentId': 1, ownerId: 1 },
    },
    {
      id: 'CALENDAR_DEWORMING_SOURCE',
      key: { 'source.recordId': 1, ownerId: 1 },
    },
  ],
};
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

type AnimalStamp = { animalId: string; ownershipVersion: number };
type AnimalSummary = { id: string; name: string; code: string };
type EventRow = CalendarEventFields & {
  source?: CalendarDoseSource;
  applicationKey?: string;
  _id: string;
  ownerId: string;
  creationFingerprint: string;
  associations: AnimalStamp[];
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  reminderJobs: CalendarReminderJob[];
  nextReminderAt?: string;
};

export type CalendarCursor = { startsAt: string; id: string };
type DewormingDose = {
  id: string;
  animalId: string;
  ownerId: string;
  nextDoseDate: string | null;
  reminderDays: number[];
  deletedAt?: string | null;
};
type ReminderCursor = { nextReminderAt: string; _id: string };

const missing = () => new ResourceNotFoundError('Calendar event was not found');
const changed = () =>
  new ConflictError('Calendar event changed; reload it before editing');

@Injectable()
export class MongoCalendarEvents implements OnModuleInit {
  private readonly logger = new Logger(MongoCalendarEvents.name);
  private prepared = false;
  private afterCard?: string;
  private afterDeworming?: string;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit() {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [events.name, 'notifications', 'notification_outbox'],
      this.logger,
      'calendar',
      [events, ...FLOW_REQUIREMENTS],
    );
  }

  async create(
    ownerId: string,
    key: string,
    fields: CalendarEventFields,
    animalIds: string[],
    prepareAnimals: () => Promise<unknown>,
  ) {
    const id = uuidV5(
      JSON.stringify(['calendar-event', ownerId, key.toLowerCase()]),
      uuidV5.URL,
    );
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([fields, [...animalIds].sort()]))
      .digest('hex');
    const replay = async (previous: EventRow) => {
      if (previous.creationFingerprint !== fingerprint)
        throw new ConflictError(
          'Idempotency-Key is already used for another calendar event',
        );
      if (previous.deletedAt) throw missing();
      return { event: await this.view(ownerId, previous), created: false };
    };
    const previous = await this.rows().findOne({ _id: id, ownerId }, majority);
    if (previous) return replay(previous);
    await prepareAnimals();
    try {
      const row = await this.connection.transaction(async (session) => {
        const associations = await this.fenceAnimals(
          ownerId,
          animalIds,
          session,
        );
        const at = new Date().toISOString();
        const reminderJobs = this.jobs(id, fields, at);
        const created: EventRow = {
          ...fields,
          _id: id,
          ownerId,
          creationFingerprint: fingerprint,
          associations,
          version: 1,
          createdAt: at,
          updatedAt: at,
          reminderJobs,
          ...(reminderJobs[0] && { nextReminderAt: reminderJobs[0].at }),
        };
        await this.rows().insertOne(created, { session });
        return created;
      }, transactionOptions);
      return { event: await this.view(ownerId, row), created: true };
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000)
        throw error;
      const raced = await this.rows().findOne({ _id: id, ownerId }, majority);
      if (!raced) throw error;
      return replay(raced);
    }
  }

  async backfillDoses(now: Date, limit: number) {
    const today = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    const cards =
      this.db().collection<MedicalDocumentPrimitiveType>('medical_documents');
    const records = this.db().collection<DewormingDose & { _id: string }>(
      'animal_deworming_records',
    );
    const activeCards = {
      status: MedicalDocumentStatus.Accepted,
      finalCategory: MedicalDocumentType.VaccinationCard,
      calendarManaged: { $ne: true },
      'validatedExtraction.vaccinations.nextDoseDate': { $gte: today },
    };
    const activeRecords = {
      deletedAt: null,
      calendarManaged: { $ne: true },
      nextDoseDate: { $gte: today },
    };
    const pendingCards = await cards
      .find(
        {
          ...activeCards,
          ...(this.afterCard && { id: { $gt: this.afterCard } }),
        },
        { ...majority, projection: { id: 1 } },
      )
      .sort({ id: 1 })
      .limit(limit)
      .toArray();
    const pendingRecords = await records
      .find(
        {
          ...activeRecords,
          ...(this.afterDeworming && { _id: { $gt: this.afterDeworming } }),
        },
        { ...majority, projection: { _id: 1 } },
      )
      .sort({ _id: 1 })
      .limit(limit)
      .toArray();
    this.afterCard =
      pendingCards.length === limit ? pendingCards.at(-1)?.id : undefined;
    this.afterDeworming =
      pendingRecords.length === limit ? pendingRecords.at(-1)?._id : undefined;
    let migrated = 0;
    let failed = 0;
    for (const { id } of pendingCards) {
      try {
        await this.connection.transaction(async (session) => {
          const card = await cards.findOne({ ...activeCards, id }, { session });
          if (card) await this.syncVaccinations(card, session, today);
        }, transactionOptions);
        migrated++;
      } catch {
        failed++;
      }
    }
    for (const { _id } of pendingRecords) {
      try {
        await this.connection.transaction(async (session) => {
          const record = await records.findOne(
            { ...activeRecords, _id },
            { session },
          );
          if (record) await this.syncDeworming(record, session);
        }, transactionOptions);
        migrated++;
      } catch {
        failed++;
      }
    }
    if (migrated || failed)
      this.logger.log({ event: 'calendar-dose-backfill', migrated, failed });
    return { migrated, failed };
  }

  async syncVaccinations(
    card: MedicalDocumentPrimitiveType,
    session: ClientSession,
    from?: string,
  ) {
    if (card.status !== MedicalDocumentStatus.Accepted) return;
    const doses = vaccinationDoses(card).filter(
      (dose) => !from || dose.date >= from,
    );
    await this.syncDoses(
      card.ownerId,
      { 'source.documentId': card.id },
      doses,
      session,
    );
    await this.db()
      .collection('medical_documents')
      .updateOne(
        { id: card.id, ownerId: card.ownerId, version: card.version },
        { $set: { calendarManaged: true } },
        { session },
      );
  }

  async syncDeworming(record: DewormingDose, session: ClientSession) {
    const { id, animalId, ownerId, nextDoseDate, reminderDays } = record;
    const doses: CalendarDose[] =
      !record.deletedAt && nextDoseDate
        ? [
            {
              source: { type: 'DEWORMING', animalId, recordId: id },
              date: nextDoseDate,
              enabled: reminderDays.length > 0,
              daysBefore: reminderDays,
            },
          ]
        : [];
    await this.syncDoses(ownerId, { 'source.recordId': id }, doses, session);
    await this.db()
      .collection<{ _id: string; ownerId: string; calendarManaged?: boolean }>(
        'animal_deworming_records',
      )
      .updateOne(
        { _id: id, ownerId },
        { $set: { calendarManaged: true } },
        { session },
      );
  }

  async removeVaccinations(documentId: string, session: ClientSession) {
    const rows = this.rows();
    const active = await rows
      .find(
        { 'source.documentId': documentId, deletedAt: { $exists: false } },
        { session },
      )
      .toArray();
    for (const row of active)
      await this.retireDose(row, new Date().toISOString(), session);
  }

  private async retireDose(row: EventRow, at: string, session: ClientSession) {
    const saved = await this.rows().updateOne(
      { _id: row._id, version: row.version, deletedAt: { $exists: false } },
      {
        $set: { deletedAt: at, updatedAt: at, reminderJobs: [] },
        $unset: { nextReminderAt: '' },
        $inc: { version: 1 },
      },
      { session },
    );
    if (saved.matchedCount !== 1) throw changed();
  }

  private async currentDose(row: EventRow, session: ClientSession) {
    const source = row.source;
    if (!source) return true;
    const animal = await this.db()
      .collection('animals')
      .findOne(
        {
          id: source.animalId,
          ownerId: row.ownerId,
          isActive: { $ne: false },
        },
        { session, projection: { id: 1 } },
      );
    if (!animal) return false;
    if (source.type === 'DEWORMING') {
      const record = await this.db()
        .collection<DewormingDose>('animal_deworming_records')
        .findOne(
          {
            id: source.recordId,
            animalId: source.animalId,
            ownerId: row.ownerId,
            nextDoseDate: row.startDate,
            deletedAt: null,
          },
          { session },
        );
      return (
        !!record &&
        JSON.stringify(record.reminderDays) ===
          JSON.stringify(row.reminder.daysBefore)
      );
    }
    const card = await this.db()
      .collection<MedicalDocumentPrimitiveType>('medical_documents')
      .findOne(
        {
          id: source.documentId,
          ownerId: row.ownerId,
          status: MedicalDocumentStatus.Accepted,
        },
        { session },
      );
    return (
      !!card &&
      vaccinationDoses(card).some(
        (dose) =>
          dose.source.type === 'VACCINATION' &&
          dose.source.vaccinationId === source.vaccinationId &&
          dose.source.animalId === source.animalId &&
          dose.date === row.startDate &&
          dose.enabled &&
          JSON.stringify(dose.daysBefore) ===
            JSON.stringify(row.reminder.daysBefore),
      )
    );
  }

  private async syncDoses(
    ownerId: string,
    origin: Record<string, string>,
    doses: CalendarDose[],
    session: ClientSession,
  ) {
    const rows = this.rows();
    const existing = await rows
      .find({ ownerId, ...origin, deletedAt: { $exists: false } }, { session })
      .toArray();
    const at = new Date().toISOString();
    const used = new Set<string>();
    for (const dose of doses) {
      const { source } = dose;
      const animal = await this.db()
        .collection<AnimalSummary>('animals')
        .findOne(
          { id: source.animalId, ownerId },
          { session, projection: { name: 1 } },
        );
      if (!animal) throw new ConflictError('CALENDAR_DOSE_OWNER_CHANGED');
      const associations = await this.fenceAnimals(
        ownerId,
        [source.animalId],
        session,
      );
      const [{ ownershipVersion }] = associations;
      const fields = doseFields(dose, animal.name);
      const candidates = existing.filter(
        (row) =>
          row.associations[0]?.ownershipVersion === ownershipVersion &&
          row.source?.animalId === source.animalId &&
          !used.has(row._id),
      );
      let previous = candidates.find(
        (row) =>
          source.type === 'DEWORMING' ||
          (row.source?.type === 'VACCINATION' &&
            row.source.vaccinationId === source.vaccinationId),
      );
      if (!previous && dose.applicationKey) {
        const sameApplication = candidates.filter(
          (row) => row.applicationKey === dose.applicationKey,
        );
        const unique = doses.filter(
          (other) =>
            other.source.animalId === source.animalId &&
            other.applicationKey === dose.applicationKey,
        );
        if (sameApplication.length === 1 && unique.length === 1)
          previous = sameApplication[0];
      }
      const identity = JSON.stringify([
        'calendar-dose',
        ownerId,
        ownershipVersion,
        source,
      ]);
      const _id = previous?._id ?? uuidV5(identity, uuidV5.URL);
      used.add(_id);
      if (
        previous &&
        JSON.stringify(previous.source) === JSON.stringify(source) &&
        previous.applicationKey === dose.applicationKey &&
        previous.startDate === fields.startDate &&
        previous.name === fields.name &&
        previous.reminder.enabled === fields.reminder.enabled &&
        JSON.stringify(previous.reminder.daysBefore) ===
          JSON.stringify(fields.reminder.daysBefore)
      )
        continue;
      const reminderJobs = this.jobs(_id, fields, at);
      const saved = await rows.updateOne(
        { _id, ownerId, ...(previous && { version: previous.version }) },
        {
          $set: {
            ...fields,
            source,
            associations,
            updatedAt: at,
            reminderJobs,
            ...(dose.applicationKey && { applicationKey: dose.applicationKey }),
            ...(reminderJobs[0] && { nextReminderAt: reminderJobs[0].at }),
          },
          $setOnInsert: {
            createdAt: at,
            creationFingerprint: createHash('sha256')
              .update(identity)
              .digest('hex'),
          },
          $unset: {
            deletedAt: '',
            ...(!dose.applicationKey && { applicationKey: '' }),
            ...(!reminderJobs.length && { nextReminderAt: '' }),
          },
          $inc: { version: 1 },
        },
        { session, upsert: !previous },
      );
      if (!saved.matchedCount && !saved.upsertedCount) throw changed();
    }
    for (const row of existing)
      if (!used.has(row._id)) await this.retireDose(row, at, session);
  }

  async find(ownerId: string, id: string) {
    const row = await this.rows().findOne(
      { _id: id, ownerId, deletedAt: { $exists: false } },
      majority,
    );
    if (!row) throw missing();
    const event = await this.view(ownerId, row);
    if (!this.showEvent(row, event.animalIds.length, new Date().toISOString()))
      throw missing();
    return event;
  }

  async copyForOwnershipChange(
    {
      transferId,
      animalId,
      ownerId,
      recipientId,
      ownershipVersion,
    }: ArchiveDefinition,
    effectiveAt: string,
    session: ClientSession,
    connection: Connection,
  ): Promise<void> {
    if (connection !== this.connection || !session.inTransaction())
      throw new ConflictError(
        'Calendar transfer requires the ownership transaction',
      );

    const rows = this.rows();
    const upcoming = rows.find(
      {
        ownerId,
        deletedAt: { $exists: false },
        endsAt: { $gt: effectiveAt },
        associations: { $elemMatch: { animalId, ownershipVersion } },
      },
      {
        ...read,
        session,
        projection: {
          name: 1,
          notes: 1,
          allDay: 1,
          startsAt: 1,
          endsAt: 1,
          startDate: 1,
          endDate: 1,
          timeZone: 1,
          reminder: 1,
          source: 1,
          applicationKey: 1,
          associations: 1,
          version: 1,
        },
      },
    );
    const association = { animalId, ownershipVersion: ownershipVersion + 1 };
    for await (const {
      _id: sourceId,
      associations,
      version,
      ...fields
    } of upcoming) {
      const identity = JSON.stringify([
        'calendar-transfer',
        transferId,
        sourceId,
      ]);
      const _id = uuidV5(identity, uuidV5.URL);
      // Each item commits independently. The first item creates the event and
      // later items extend its associations, preserving any recipient edits.
      const copy = await rows.findOne(
        { _id, ownerId: recipientId },
        { ...read, session },
      );
      if (!copy) {
        const reminderJobs = this.jobs(_id, fields, effectiveAt);
        await rows.insertOne(
          {
            ...fields,
            _id,
            ownerId: recipientId,
            creationFingerprint: createHash('sha256')
              .update(identity)
              .digest('hex'),
            reminderJobs,
            ...(reminderJobs[0] && { nextReminderAt: reminderJobs[0].at }),
            associations: [association],
            version: 1,
            createdAt: effectiveAt,
            updatedAt: effectiveAt,
          },
          { session },
        );
      } else if (
        !copy.deletedAt &&
        !copy.associations.some((entry) => entry.animalId === animalId)
      ) {
        await rows.updateOne(
          { _id, ownerId: recipientId },
          {
            $push: { associations: association },
            $set: { updatedAt: effectiveAt },
            $inc: { version: 1 },
          },
          { session },
        );
      }

      const remaining = associations.filter(
        (entry) =>
          entry.animalId !== animalId ||
          entry.ownershipVersion !== ownershipVersion,
      );
      const saved = await rows.updateOne(
        { _id: sourceId, ownerId, version, deletedAt: { $exists: false } },
        {
          $set: {
            associations: remaining,
            updatedAt: effectiveAt,
            ...(!remaining.length && {
              deletedAt: effectiveAt,
              reminderJobs: [],
            }),
          },
          ...(!remaining.length && { $unset: { nextReminderAt: '' } }),
          $inc: { version: 1 },
        },
        { session },
      );
      if (saved.matchedCount !== 1) throw changed();
    }
  }

  async list(
    ownerId: string,
    range: ReturnType<typeof calendarRange>,
    limit: number,
    after?: CalendarCursor,
  ) {
    const overlap = {
      $or: [
        {
          allDay: false,
          startsAt: { $lt: range.until },
          endsAt: { $gt: range.since },
        },
        {
          allDay: true,
          startDate: { $lt: range.to },
          endDate: { $gt: range.from },
        },
      ],
    };
    const at = new Date().toISOString();
    const selected: {
      row: EventRow;
      event: ReturnType<MongoCalendarEvents['present']>;
    }[] = [];
    let cursor = after;
    while (selected.length <= limit) {
      const page = cursor && {
        $or: [
          { startsAt: { $gt: cursor.startsAt } },
          { startsAt: cursor.startsAt, _id: { $gt: cursor.id } },
        ],
      };
      const rows = await this.rows()
        .find(
          {
            ownerId,
            deletedAt: { $exists: false },
            ...(page ? { $and: [overlap, page] } : overlap),
          },
          majority,
        )
        .sort({ startsAt: 1, _id: 1 })
        .limit(limit + 1)
        .toArray();
      const animals = await this.visibleAnimals(ownerId, rows);
      for (const row of rows) {
        const event = this.present(row, animals);
        if (this.showEvent(row, event.animalIds.length, at))
          selected.push({ row, event });
      }
      if (rows.length <= limit) break;
      const last = rows[rows.length - 1];
      cursor = { startsAt: last.startsAt, id: last._id };
    }
    const tail = selected[limit - 1]?.row;
    return {
      items: selected.slice(0, limit).map(({ event }) => event),
      ...(selected.length > limit && {
        after: { startsAt: tail.startsAt, id: tail._id },
      }),
    };
  }

  private showEvent(row: EventRow, visibleAnimalCount: number, at: string) {
    if (row.source) return visibleAnimalCount === 1;
    // Before transfers removed associations, the sender could keep a future appointment with only stale ownership stamps.
    return (
      row.endsAt <= at ||
      row.associations.length === 0 ||
      visibleAnimalCount > 0
    );
  }

  async update(
    ownerId: string,
    id: string,
    version: number,
    fields: CalendarEventFields,
    animalIds: string[],
    prepareAnimals: () => Promise<unknown>,
  ) {
    const filter = { _id: id, ownerId, deletedAt: { $exists: false } };
    const previous = await this.rows().findOne(filter, majority);
    if (!previous) throw missing();
    if (previous.version !== version) throw changed();
    if (previous.source)
      throw new ConflictError('CALENDAR_DOSE_EDIT_AT_SOURCE');
    await prepareAnimals();
    const saved = await this.connection.transaction(async (session) => {
      const associations = await this.fenceAnimals(ownerId, animalIds, session);
      const updatedAt = new Date().toISOString();
      const reminderJobs = this.jobs(id, fields, updatedAt);
      const { startDate, endDate, ...common } = fields;
      const row = await this.rows().findOneAndUpdate(
        { ...filter, version },
        {
          $set: {
            ...common,
            associations,
            updatedAt,
            reminderJobs,
            ...(startDate && { startDate }),
            ...(endDate && { endDate }),
            ...(reminderJobs[0] && { nextReminderAt: reminderJobs[0].at }),
          },
          $unset: {
            ...(!fields.allDay && { startDate: '', endDate: '' }),
            ...(!reminderJobs.length && { nextReminderAt: '' }),
          },
          $inc: { version: 1 },
        },
        { session, returnDocument: 'after' },
      );
      if (!row) throw changed();
      return row;
    }, transactionOptions);
    return this.view(ownerId, saved);
  }

  async remove(ownerId: string, id: string, version: number) {
    const at = new Date().toISOString();
    const removed = await this.rows().updateOne(
      {
        _id: id,
        ownerId,
        version,
        deletedAt: { $exists: false },
        source: { $exists: false },
      },
      {
        $set: {
          deletedAt: at,
          updatedAt: at,
          reminderJobs: [],
          associations: [],
          name: '',
          notes: '',
        },
        $unset: { nextReminderAt: '' },
        $inc: { version: 1 },
      },
      { writeConcern: { w: 'majority' } },
    );
    if (removed.matchedCount === 1) return;
    const row = await this.rows().findOne({ _id: id, ownerId }, majority);
    if (!row) throw missing();
    if (row.source) throw new ConflictError('CALENDAR_DOSE_EDIT_AT_SOURCE');
    if (!row.deletedAt) throw changed();
  }

  async due(at: string, limit: number, after?: ReminderCursor) {
    return this.rows()
      .find(
        {
          nextReminderAt: { $lte: at },
          ...(after && {
            $or: [
              { nextReminderAt: { $gt: after.nextReminderAt } },
              { nextReminderAt: after.nextReminderAt, _id: { $gt: after._id } },
            ],
          }),
        },
        majority,
      )
      .project<ReminderCursor>({ _id: 1, nextReminderAt: 1 })
      .sort({ nextReminderAt: 1, _id: 1 })
      .limit(limit)
      .toArray();
  }

  async publish(id: string, at: string) {
    await this.connection.transaction(async (session) => {
      const row = await this.rows().findOne(
        {
          _id: id,
          deletedAt: { $exists: false },
          nextReminderAt: { $lte: at },
        },
        { ...read, session },
      );
      if (!row) return;
      const visible = await this.visibleAnimals(row.ownerId, [row], session);
      const show =
        this.showEvent(row, this.present(row, visible).animalIds.length, at) &&
        (await this.currentDose(row, session));
      const future = show ? row.reminderJobs.filter((job) => job.at > at) : [];
      await this.rows().updateOne(
        { _id: id },
        {
          $set: {
            reminderJobs: future,
            ...(future[0] && { nextReminderAt: future[0].at }),
          },
          ...(!future.length && { $unset: { nextReminderAt: '' } }),
        },
        { session },
      );
      if (!show) return;
      const db = this.db();
      for (const job of row.reminderJobs) {
        if (job.at > at || job.expiresAt <= at) continue;
        if (row.source && row.startDate) {
          const oldId = previousDoseNoticeId(
            row.source,
            row.startDate,
            job.at.slice(0, 10),
            job.daysBefore,
          );
          const previous = await db
            .collection<NotificationRecord>('notifications')
            .findOne(
              { _id: oldId, userId: row.ownerId },
              { session, projection: { _id: 1 } },
            );
          if (previous) continue;
        }
        const notice: NotificationRecord = {
          _id: job.id,
          userId: row.ownerId,
          type: CALENDAR_REMINDER_NOTICE,
          calendarEventId: id,
          itemIds: [],
          title: 'Recordatorio de agenda',
          text: row.name,
          createdAt: at,
        };
        const saved = await db
          .collection<NotificationRecord>('notifications')
          .updateOne(
            { _id: job.id },
            { $setOnInsert: notice },
            { session, upsert: true },
          );
        if (!saved.upsertedCount) continue;
        await db.collection<PushOutbox>('notification_outbox').insertOne(
          {
            _id: job.id,
            userId: row.ownerId,
            notificationId: job.id,
            status: 'PENDING',
            attempts: 0,
            revision: 0,
            pushProtocol: CALENDAR_PUSH_PROTOCOL,
            createdAt: at,
          },
          { session },
        );
      }
    }, transactionOptions);
  }

  async fencePush(
    notice: NotificationRecord,
    at: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw new ServiceUnavailableException(
        'Calendar push requires the application transaction',
      );
    if (!notice.calendarEventId) return false;
    const filter = {
      _id: notice.calendarEventId,
      ownerId: notice.userId,
      deletedAt: { $exists: false },
    };
    const current = await this.rows().findOne(filter, { ...read, session });
    if (
      !current ||
      !(await this.currentDose(current, session)) ||
      !calendarReminderJobs(current._id, current).some(
        (job) => job.id === notice._id && job.at <= at && at < job.expiresAt,
      )
    )
      return false;
    const visible = await this.visibleAnimals(
      notice.userId,
      [current],
      session,
    );
    if (
      !this.showEvent(
        current,
        this.present(current, visible).animalIds.length,
        at,
      )
    )
      return false;
    const fenced = await this.rows().updateOne(
      { ...filter, version: current.version },
      { $inc: { pushFence: 1 } },
      { session },
    );
    if (fenced.matchedCount !== 1) throw changed();
    return true;
  }

  private jobs(id: string, fields: CalendarEventFields, at: string) {
    return calendarReminderJobs(id, fields)
      .filter((job) => job.expiresAt > at)
      .sort((a, b) => a.at.localeCompare(b.at));
  }

  private async fenceAnimals(
    ownerId: string,
    ids: string[],
    session: ClientSession,
  ) {
    const associations: AnimalStamp[] = [];
    for (const animalId of [...ids].sort()) {
      const control = await this.controls().findOneAndUpdate(
        { animalId, ownerId, transferLock: { $exists: false } },
        { $inc: { calendarAssociationFence: 1 } },
        {
          session,
          returnDocument: 'after',
          projection: { ownershipVersion: 1 },
        },
      );
      if (!control)
        throw new ConflictError(
          'An associated animal changed owner or is reserved for transfer',
        );
      associations.push({
        animalId,
        ownershipVersion: control.ownershipVersion,
      });
    }
    return associations;
  }

  private async visibleAnimals(
    ownerId: string,
    rows: EventRow[],
    session?: ClientSession,
  ) {
    const ids = [
      ...new Set(
        rows.flatMap(({ associations }) =>
          associations.map(({ animalId }) => animalId),
        ),
      ),
    ];
    const visible = new Map<
      string,
      AnimalSummary & { ownershipVersion: number }
    >();
    if (!ids.length) return visible;
    const options = session ? { ...read, session } : majority;
    const names = await this.db()
      .collection<AnimalSummary & { ownerId: string }>('animals')
      .find(
        { id: { $in: ids }, ownerId },
        { ...options, projection: { _id: 0, id: 1, name: 1, code: 1 } },
      )
      .toArray();
    const versions = await this.controls()
      .find(
        { animalId: { $in: ids }, ownerId },
        {
          ...options,
          projection: { animalId: 1, ownershipVersion: 1 },
        },
      )
      .toArray();
    const byAnimal = new Map(
      versions.map(({ animalId, ownershipVersion }) => [
        animalId,
        ownershipVersion,
      ]),
    );
    for (const animal of names) {
      const ownershipVersion = byAnimal.get(animal.id);
      if (ownershipVersion !== undefined)
        visible.set(animal.id, {
          id: animal.id,
          name: animal.name,
          code: animal.code,
          ownershipVersion,
        });
    }
    return visible;
  }

  private present(
    row: EventRow,
    visible: Awaited<ReturnType<MongoCalendarEvents['visibleAnimals']>>,
  ) {
    const animals = row.associations.flatMap(
      ({ animalId, ownershipVersion }) => {
        const animal = visible.get(animalId);
        return animal?.ownershipVersion === ownershipVersion
          ? [{ id: animal.id, name: animal.name, code: animal.code }]
          : [];
      },
    );
    return {
      id: row._id,
      name: row.name,
      notes: row.notes,
      version: row.version,
      allDay: row.allDay,
      timeZone: row.timeZone,
      reminder: row.reminder,
      ...(row.source && { source: row.source }),
      ...(row.allDay
        ? { startDate: row.startDate, endDate: row.endDate }
        : { startsAt: row.startsAt, endsAt: row.endsAt }),
      animalIds: animals.map(({ id }) => id),
      animals,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private async view(ownerId: string, row: EventRow) {
    return this.present(row, await this.visibleAnimals(ownerId, [row]));
  }

  private controls() {
    return this.db().collection<AnimalStamp & { ownerId: string }>(
      'animal_ownership_controls',
    );
  }

  private rows() {
    return this.db().collection<EventRow>(events.name);
  }

  private db() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException('Calendar storage is unavailable');
    return this.connection.db;
  }
}
