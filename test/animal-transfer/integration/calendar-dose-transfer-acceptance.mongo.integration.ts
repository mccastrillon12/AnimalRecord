import { MongoCalendarEvents } from '../../../src/context/calendar/infrastructure/mongo-calendar-events';
import { calendarRange } from '../../../src/context/calendar/domain/calendar-event';
import { MongoDeworming } from '../../../src/context/animal-deworming/mongo-deworming';
import { dewormingFields } from '../../../src/context/animal-deworming/deworming-record';
import { MongoAnimalWeights } from '../../../src/context/animal-weight/infrastructure/mongo-animal-weights';
import type { AwsManualPhotoStorage } from '../../../src/context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { promotionTestId as id } from '../fixtures/media-promotion.fixture';
import { otpActor, otpOther } from '../fixtures/transfer-otp.fixture';
import { TransferAcceptanceMongoFixture } from './support/transfer-acceptance-mongo-fixture';
import { readAcceptanceMongoSettings } from './support/transfer-acceptance-mongo-safety';

describe('Calendar events from confirmed doses', () => {
  it('backfills only assigned vaccinations, preserves event IDs and retires the source without touching manual events', async () => {
    const f = new TransferAcceptanceMongoFixture();
    try {
      await f.open(readAcceptanceMongoSettings(process.env));
      const { animalIds } = await f.seedAcceptance(2);
      const { connection, rows } = f.left;
      const calendar = new MongoCalendarEvents(connection);
      await calendar.onModuleInit();
      const documentId = id(781);
      const nextDoseDate = '2030-02-28';
      const card = {
        id: documentId,
        ownerId: otpActor,
        status: 'ACCEPTED',
        finalCategory: 'VACCINATION_CARD',
        version: 1,
        animalIds,
        assignments: animalIds.map((animalId) => ({
          animalId,
          extractedItemIds: ['rabies'],
        })),
        validatedExtraction: {
          vaccinations: [
            {
              id: 'rabies',
              name: 'Rabia',
              nextDoseDate,
              applicationDate: '2026-02-28',
            },
            { id: 'unassigned', name: 'Otra', nextDoseDate },
          ],
        },
        vaccinationReminders: [
          {
            animalId: animalIds[0],
            vaccinationId: 'rabies',
            nextDoseDate,
            daysBefore: [7, 1, 0],
            enabled: true,
          },
        ],
      };
      await rows.medical.collection.insertOne({ ...card });
      await rows.medical.collection.insertOne({
        ...card,
        id: id(782),
        status: 'REVIEW_PENDING',
      });
      const range = calendarRange('2030-02-01', '2030-03-31', 'America/Bogota');
      await rows.controls.collection.updateOne(
        { animalId: animalIds[1] },
        { $set: { transferLock: { transferId: id(783) } } },
      );
      expect(await calendar.backfillDoses(new Date(), 50)).toEqual({
        migrated: 0,
        failed: 1,
      });
      expect((await calendar.list(otpActor, range, 10)).items).toEqual([]);
      await rows.controls.collection.updateOne(
        { animalId: animalIds[1] },
        { $unset: { transferLock: '' } },
      );
      expect(await calendar.backfillDoses(new Date(), 50)).toEqual({
        migrated: 1,
        failed: 0,
      });
      expect(await calendar.backfillDoses(new Date(), 50)).toEqual({
        migrated: 0,
        failed: 0,
      });
      const { items } = await calendar.list(otpActor, range, 10);
      expect(items).toHaveLength(2);
      const first = items.find((item) => item.animalIds[0] === animalIds[0])!;
      expect(first).toMatchObject({
        source: {
          type: 'VACCINATION',
          documentId,
          vaccinationId: 'rabies',
          animalId: animalIds[0],
        },
        startDate: nextDoseDate,
        endDate: '2030-03-01',
        reminder: { enabled: true, daysBefore: [7, 1, 0] },
      });
      expect(items.find((item) => item.id !== first.id)?.reminder).toEqual({
        enabled: false,
        daysBefore: [],
      });
      await expect(
        calendar.remove(otpActor, first.id, first.version),
      ).rejects.toThrow('CALENDAR_DOSE_EDIT_AT_SOURCE');
      await expect(calendar.find(otpOther, first.id)).rejects.toThrow(
        'not found',
      );
      const raw =
        connection.db!.collection<
          Parameters<MongoCalendarEvents['syncVaccinations']>[0]
        >('medical_documents');
      await connection.transaction(async (session) => {
        const changed = await raw.findOneAndUpdate(
          { id: documentId },
          {
            $set: {
              'vaccinationReminders.0.enabled': false,
              assignments: [card.assignments[0]],
              animalIds: [animalIds[0]],
            },
            $inc: { version: 1 },
          },
          { session, returnDocument: 'after' },
        );
        await calendar.syncVaccinations(changed!, session);
      });
      const updated = await calendar.find(otpActor, first.id);
      expect(updated).toMatchObject({
        version: 2,
        reminder: { enabled: false, daysBefore: [7, 1, 0] },
      });
      expect((await calendar.list(otpActor, range, 10)).items).toHaveLength(1);
      await connection.transaction(async (session) => {
        const changed = await raw.findOneAndUpdate(
          { id: documentId },
          {
            $set: {
              'validatedExtraction.vaccinations.0.id': 'new-id',
              'validatedExtraction.vaccinations.0.nextDoseDate': '2030-03-15',
              'assignments.0.extractedItemIds': ['new-id'],
            },
            $inc: { version: 1 },
          },
          { session, returnDocument: 'after' },
        );
        await calendar.syncVaccinations(changed!, session);
      });
      expect(await calendar.find(otpActor, first.id)).toMatchObject({
        version: 3,
        startDate: '2030-03-15',
        source: { vaccinationId: 'new-id' },
      });
      await connection.transaction(async (session) => {
        await raw.deleteOne({ id: documentId }, { session });
        await calendar.removeVaccinations(documentId, session);
      });
      expect((await calendar.list(otpActor, range, 10)).items).toEqual([]);
    } finally {
      await f.close();
    }
  });

  it('keeps one deworming event, schedules only the current date and removes it with the record', async () => {
    const f = new TransferAcceptanceMongoFixture();
    try {
      await f.open(readAcceptanceMongoSettings(process.env));
      const {
        animalIds: [animalId],
      } = await f.seedAcceptance(1);
      const { connection, rows } = f.left;
      const calendar = new MongoCalendarEvents(connection);
      await calendar.onModuleInit();
      const storage = new MongoDeworming(
        connection,
        {} as AwsManualPhotoStorage,
        new MongoAnimalWeights(connection),
        calendar,
      );
      await storage.onModuleInit();
      const now = new Date();
      const fields = dewormingFields(
        {
          appliedOn: '2025-01-01',
          type: 'INTERNAL',
          brand: 'Milpro',
          dose: '1',
          nextDoseDate: '2030-03-01',
        },
        now,
      );
      const created = await storage.create(
        animalId,
        otpActor,
        id(801),
        fields,
        now.toISOString(),
      );
      await storage.create(
        animalId,
        otpActor,
        id(801),
        fields,
        now.toISOString(),
      );
      const range = calendarRange('2030-03-01', '2030-04-01', 'America/Bogota');
      const { items } = await calendar.list(otpActor, range, 10);
      expect(items).toHaveLength(1);
      const event = items[0];
      expect(event).toMatchObject({
        source: { type: 'DEWORMING', recordId: created.record.id, animalId },
        reminder: { enabled: false, daysBefore: [] },
      });
      const changed = await storage.update(
        animalId,
        otpActor,
        created.record.id,
        1,
        {
          ...fields,
          nextDoseDate: '2030-03-02',
          reminderDays: [1],
          dueDays: ['2030-03-01'],
        },
        now.toISOString(),
        false,
      );
      expect(await calendar.find(otpActor, event.id)).toMatchObject({
        startDate: '2030-03-02',
        version: 2,
      });
      expect(await storage.dueRecords('2030-03-01', 10)).toEqual([]);
      await calendar.publish(event.id, '2030-03-01T14:00:00.000Z');
      await calendar.publish(event.id, '2030-03-01T14:00:00.000Z');
      expect(
        await rows.notices.countDocuments({ calendarEventId: event.id }),
      ).toBe(1);
      await storage.remove(
        animalId,
        otpActor,
        created.record.id,
        changed.version,
        now.toISOString(),
      );
      await expect(calendar.find(otpActor, event.id)).rejects.toThrow(
        'not found',
      );
      expect(await rows.medical.countDocuments()).toBe(0);
    } finally {
      await f.close();
    }
  });
});
