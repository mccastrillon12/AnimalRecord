import { type ClientSession, type Connection } from 'mongoose';
import { MedicalDocumentStatus } from '../../../src/context/medical-document/domain/medical-document';
import { MongoVaccinationReminders } from '../../../src/context/medical-document/infrastructure/persistence/mongo/mongo-vaccination-reminders';
import { type NotificationRecord } from '../../../src/context/notification/domain/notification';

type Row = Record<string, unknown>;

const firstDay = '2027-03-09';
const doseDay = '2027-03-10';
const documentId = '1c9832be-2269-4656-aea9-763a149720ba';
const target = 'dog';
const vaccinationId = 'vaccine';
const at = (day: string, time = '14:00:00') => new Date(`${day}T${time}Z`);

function values(value: unknown, path: string[]): unknown[] {
  if (path.length === 0) return Array.isArray(value) ? value : [value];
  const [key, ...rest] = path;
  if (Array.isArray(value) && !/^\d+$/.test(key))
    return value.flatMap((item: unknown) => values(item, path));
  return values((value as Row | undefined)?.[key], rest);
}

function matches(record: Row, filter: Row) {
  return Object.entries(filter).every(([key, condition]) => {
    const actual = values(record, key.split('.'));
    if (condition && typeof condition === 'object') {
      const operators = condition as Row;
      if ('$exists' in operators)
        return (
          actual.some((value) => value !== undefined) === operators.$exists
        );
      if ('$gt' in operators)
        return actual.some(
          (value) => typeof value === 'string' && value > String(operators.$gt),
        );
      if ('$ne' in operators) return !actual.includes(operators.$ne);
    }
    return actual.includes(condition);
  });
}

function setup() {
  const card: Row = {
    id: documentId,
    version: 1,
    ownerId: 'A',
    status: MedicalDocumentStatus.Accepted,
    finalCategory: 'VACCINATION_CARD',
    animalIds: [target],
    assignments: [{ animalId: target, extractedItemIds: [vaccinationId] }],
    validatedExtraction: {
      vaccinations: [
        { id: vaccinationId, name: 'Rabia', nextDoseDate: doseDay },
      ],
    },
    vaccinationReminders: [
      {
        animalId: target,
        vaccinationId,
        nextDoseDate: doseDay,
        enabled: true,
        daysBefore: [1, 0],
      },
    ],
  };
  const animal = { id: target, ownerId: 'A', name: 'Thor', isActive: true };
  const control: Row = { animalId: target, ownerId: 'A', activeWrites: [] };
  const tables: Record<string, Row[]> = {
    medical_documents: [card],
    animals: [animal],
    animal_ownership_controls: [control],
    notifications: [],
    notification_outbox: [],
  };
  const writes = { failOutbox: false };
  const createIndex = jest.fn();
  const db = {
    listCollections: () => ({
      toArray: () =>
        Object.keys(tables).map((name) => ({ name, type: 'collection' })),
    }),
    collection: (name: string) => ({
      listIndexes: () => ({ toArray: () => [] }),
      createIndex,
      find: (filter: Row) => {
        const rows = tables[name].filter((row) => matches(row, filter));
        const cursor = {
          sort: () => {
            rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
            return cursor;
          },
          limit: (n: number) => ({ toArray: () => rows.slice(0, n) }),
        };
        return cursor;
      },
      findOne: (filter: Row) =>
        tables[name].find((row) => matches(row, filter)) ?? null,
      updateOne: (filter: Row, change: { $set?: Row; $inc?: Row }) => {
        const row = tables[name].find((entry) => matches(entry, filter));
        if (!row) return { matchedCount: 0 };
        Object.assign(row, change.$set);
        for (const [key, amount] of Object.entries(change.$inc ?? {}))
          row[key] = Number(row[key] ?? 0) + Number(amount);
        return { matchedCount: 1 };
      },
      insertMany: (rows: Row[]) => {
        if (name === 'notification_outbox' && writes.failOutbox)
          throw new Error('simulated unavailable outbox');
        for (const row of rows) {
          if (tables[name].some((entry) => entry._id === row._id))
            throw new Error('duplicate _id');
          tables[name].push(row);
        }
      },
    }),
  };
  const session = { inTransaction: () => true } as ClientSession;
  const connection = {
    db,
    transaction: async (work: (s: ClientSession) => Promise<void>) => {
      const previous = structuredClone(tables);
      try {
        await work(session);
      } catch (error) {
        for (const [name, rows] of Object.entries(tables)) {
          rows.length = previous[name].length;
          rows.forEach((row, index) => {
            for (const key of Object.keys(row)) delete row[key];
            Object.assign(row, previous[name][index]);
          });
        }
        throw error;
      }
    },
  } as unknown as Connection;
  return {
    connection,
    session,
    tables,
    card,
    animal,
    control,
    createIndex,
    writes,
  };
}

async function repository(connection: Connection) {
  const storage = new MongoVaccinationReminders(connection);
  await storage.onModuleInit();
  return storage;
}

describe('Mongo vaccination reminder dispatch', () => {
  it('indexes configurations already stored and starts the Bogotá window at 09:00', async () => {
    const f = setup();
    const storage = await repository(f.connection);
    expect(f.createIndex).toHaveBeenCalledWith(
      { vaccinationReminderDueDays: 1, id: 1 },
      expect.any(Object),
    );
    expect(await storage.dueDocuments(firstDay, 5)).toEqual([]);
    await storage.backfill(10);
    expect(await storage.dueDocuments(firstDay, 5)).toEqual([documentId]);
    expect(await storage.dueDocuments(firstDay, 5, documentId)).toEqual([]);
    await storage.publishDue(documentId, at(firstDay, '13:59:59'));
    expect(f.tables.notifications).toHaveLength(0);
    await storage.publishDue(documentId, at(firstDay));
    expect(f.tables.notifications).toMatchObject([
      {
        userId: 'A',
        animalId: target,
        type: 'ANIMAL_VACCINATION_REMINDER',
        vaccinationReminder: {
          documentId,
          vaccinationId,
          nextDoseDate: doseDay,
          daysBefore: 1,
        },
      },
    ]);
    expect(f.tables.notification_outbox).toMatchObject([
      {
        notificationId: f.tables.notifications[0]._id,
        pushProtocol: 'VACCINATION_REMINDER_V1',
        status: 'PENDING',
      },
    ]);
  });

  it('recovers the same day and deduplicates across restarts and ownership changes', async () => {
    const f = setup();
    const storage = await repository(f.connection);
    await storage.publishDue(documentId, at(firstDay, '19:00:00'));
    const sent = f.tables.notifications[0] as unknown as NotificationRecord;
    expect(
      await storage.fencePush(
        sent,
        at(firstDay, '19:05:00').toISOString(),
        f.session,
        f.connection,
      ),
    ).toBe(true);
    const restarted = await repository(f.connection);
    await restarted.publishDue(documentId, at(firstDay, '20:00:00'));
    f.card.ownerId = f.control.ownerId = f.animal.ownerId = 'B';
    await restarted.publishDue(documentId, at(firstDay, '21:00:00'));
    expect(
      await restarted.fencePush(
        sent,
        at(firstDay, '21:00:00').toISOString(),
        f.session,
        f.connection,
      ),
    ).toBe(false);
    expect(f.tables.notifications).toHaveLength(1);
    await restarted.publishDue(documentId, at(doseDay));
    expect(f.tables.notifications).toMatchObject([
      { userId: 'A', vaccinationReminder: { daysBefore: 1 } },
      { userId: 'B', vaccinationReminder: { daysBefore: 0 } },
    ]);
  });

  it('skips expired, disabled and inactive reminders and waits for a transfer lock', async () => {
    const f = setup();
    const storage = await repository(f.connection);
    await storage.publishDue(documentId, at('2027-03-11'));
    f.animal.isActive = false;
    await storage.publishDue(documentId, at(firstDay));
    f.animal.isActive = true;
    const [setting] = f.card.vaccinationReminders as Row[];
    setting.enabled = false;
    await storage.publishDue(documentId, at(firstDay));
    setting.enabled = true;
    f.control.transferLock = { operationId: 'pending' };
    await storage.publishDue(documentId, at(firstDay));
    expect(f.tables.notifications).toHaveLength(0);
    delete f.control.transferLock;
    await storage.publishDue(documentId, at(firstDay));
    const sent = f.tables.notifications[0] as unknown as NotificationRecord;
    setting.enabled = false;
    expect(
      await storage.fencePush(
        sent,
        at(firstDay).toISOString(),
        f.session,
        f.connection,
      ),
    ).toBe(false);
    expect(f.tables.notifications).toHaveLength(1);
  });

  it('rolls back the bell entry when the outbox write fails and can retry', async () => {
    const f = setup();
    const storage = await repository(f.connection);
    f.writes.failOutbox = true;
    await expect(storage.publishDue(documentId, at(firstDay))).rejects.toThrow(
      'unavailable outbox',
    );
    expect(f.tables.notifications).toHaveLength(0);
    expect(f.tables.notification_outbox).toHaveLength(0);
    f.writes.failOutbox = false;
    await storage.publishDue(documentId, at(firstDay));
    expect(f.tables.notifications).toHaveLength(1);
    expect(f.tables.notification_outbox).toHaveLength(1);
  });
});
