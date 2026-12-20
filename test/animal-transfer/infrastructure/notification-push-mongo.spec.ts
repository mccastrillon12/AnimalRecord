import { MODULE_METADATA } from '@nestjs/common/constants';
import { NotificationModule } from '../../../src/app/notification/notification.module';
import { NotificationPushPersistenceModule } from '../../../src/app/notification/notification-push-persistence.module';
import {
  PushAttemptSchema,
  PushDeliverySchema,
} from '../../../src/context/notification/infrastructure/notification-push.schema';
import { NotificationDeviceSchema } from '../../../src/context/notification/infrastructure/mongo-notification-devices';
import { TransferOutboxSchema } from '../../../src/context/animal-transfer/infrastructure/persistence/mongo/transfer-request.schema';
import { pushFixture } from '../fixtures/notification-push.fixture';
import { promotionTestId as id } from '../fixtures/media-promotion.fixture';
import { otpActor } from '../fixtures/transfer-otp.fixture';
import {
  GENEALOGY_PUSH_PROTOCOL,
  GENEALOGY_ADDITION_PUSH_PROTOCOL,
  GENEALOGY_DECISION_PUSH_PROTOCOL,
  GENEALOGY_RECEIVED_NOTICE,
  VACCINATION_PUSH_PROTOCOL,
  CALENDAR_PUSH_PROTOCOL,
  TRANSFER_DECISION_PUSH_PROTOCOL,
} from '../../../src/context/notification/domain/notification-push';
import {
  CALENDAR_REMINDER_NOTICE,
  GENEALOGY_ADDITION_NOTICE,
  VACCINATION_REMINDER_NOTICE,
} from '../../../src/context/notification/domain/notification';
import type { MongoCalendarEvents } from '../../../src/context/calendar/infrastructure/mongo-calendar-events';
import type { MongoVaccinationReminders } from '../../../src/context/medical-document/infrastructure/persistence/mongo/mongo-vaccination-reminders';
import type { MongoGenealogyRequests } from '../../../src/context/animal-genealogy/infrastructure/mongo-genealogy-requests';

describe('push Mongo adapter contract (no database connection)', () => {
  const activation = '2026-10-29T12:00:00.000Z';

  it.each([
    ['ACCEPTED', 'ANIMAL_TRANSFER_ACCEPTED', true],
    ['REJECTED', 'ANIMAL_TRANSFER_REJECTED', true],
    ['PARTIALLY_ACCEPTED', 'ANIMAL_TRANSFER_MIXED_RESULT', true],
    ['PROCESSING', 'ANIMAL_TRANSFER_MIXED_RESULT', false],
    ['ACCEPTED', 'ANIMAL_TRANSFER_MIXED_RESULT', false],
    ['PENDING', 'ANIMAL_TRANSFER_ACCEPTED', false],
  ] as const)(
    'grants the sender push only for its matching terminal result (%s)',
    async (status, type, send) => {
      const f = pushFixture(activation);
      f.tables.notification_outbox.get(id(1))!.pushProtocol =
        TRANSFER_DECISION_PUSH_PROTOCOL;
      f.tables.notifications.get(id(2))!.type = type;
      Object.assign(f.tables.animal_transfers.get(id(3))!, {
        senderId: otpActor,
        recipientId: id(39),
        status,
      });
      await expect(f.processor.work()).resolves.toEqual([
        send ? 'ACCEPTED' : 'NOT_GRANTED',
      ]);
      await expect(f.processor.work()).resolves.toEqual([]);
      expect(f.send).toHaveBeenCalledTimes(send ? 1 : 0);
      if (send)
        expect(f.send).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              notificationId: id(2),
              transferId: id(3),
              transferDecision: type,
              recipientId: otpActor,
            },
          }),
        );
    },
  );

  it.each([true, false])(
    'revalidates the calendar event before granting push (%s)',
    async (live) => {
      const fencePush = jest.fn().mockResolvedValue(live);
      const f = pushFixture(activation, undefined, undefined, undefined, {
        fencePush,
      } as unknown as MongoCalendarEvents);
      const outbox = f.tables.notification_outbox.get(id(1))!;
      delete outbox.transferId;
      outbox.pushProtocol = CALENDAR_PUSH_PROTOCOL;
      const notice = f.tables.notifications.get(id(2))!;
      delete notice.transferId;
      Object.assign(notice, {
        calendarEventId: id(7),
        itemIds: [],
        type: CALENDAR_REMINDER_NOTICE,
      });
      await expect(f.processor.work()).resolves.toEqual([
        live ? 'ACCEPTED' : 'NOT_GRANTED',
      ]);
      expect(fencePush).toHaveBeenCalledWith(
        notice,
        activation,
        f.session,
        f.connection,
      );
      expect(f.send).toHaveBeenCalledTimes(live ? 1 : 0);
      if (live)
        expect(f.send).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              notificationId: id(2),
              recipientId: otpActor,
              calendarEventId: id(7),
            },
          }),
        );
    },
  );

  it.each([true, false])(
    'sends a vaccination push only if the current reminder is eligible (%s)',
    async (current) => {
      const fencePush = jest.fn().mockResolvedValue(current);
      const f = pushFixture(activation, undefined, undefined, {
        fencePush,
      } as unknown as MongoVaccinationReminders);
      const outbox = f.tables.notification_outbox.get(id(1))!;
      delete outbox.transferId;
      outbox.pushProtocol = VACCINATION_PUSH_PROTOCOL;
      const notice = f.tables.notifications.get(id(2))!;
      delete notice.transferId;
      Object.assign(notice, {
        animalId: id(4),
        itemIds: [],
        type: VACCINATION_REMINDER_NOTICE,
        vaccinationReminder: {
          documentId: id(5),
          vaccinationId: 'rabies',
          nextDoseDate: '2026-10-30',
          daysBefore: 1,
        },
      });
      await expect(f.processor.work()).resolves.toEqual([
        current ? 'ACCEPTED' : 'NOT_GRANTED',
      ]);
      expect(fencePush).toHaveBeenCalledWith(
        notice,
        activation,
        f.session,
        f.connection,
      );
      if (current) {
        expect(f.send).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              notificationId: id(2),
              recipientId: otpActor,
              vaccinationReminder: {
                animalId: id(4),
                documentId: id(5),
                vaccinationId: 'rabies',
              },
            },
          }),
        );
        await expect(f.processor.work()).resolves.toEqual([]);
        expect(f.send).toHaveBeenCalledTimes(1);
      } else expect(f.send).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['disabled', undefined, true, []],
    ['before cutoff', '2026-10-29T12:00:00.001Z', true, []],
    ['stale', activation, false, ['NOT_GRANTED']],
    ['pending', activation, true, ['ACCEPTED']],
  ] as const)(
    'handles a genealogy delivery when %s',
    async (_case, cutoff, current, outcomes) => {
      const fence = jest.fn().mockResolvedValue(current);
      const genealogy = {
        fencePendingPush: fence,
      } as unknown as MongoGenealogyRequests;
      const f = pushFixture(activation, cutoff, genealogy);
      const outbox = f.tables.notification_outbox.get(id(1))!;
      delete outbox.transferId;
      Object.assign(outbox, {
        genealogyRequestId: id(3),
        pushProtocol: GENEALOGY_PUSH_PROTOCOL,
      });
      const notice = f.tables.notifications.get(id(2))!;
      delete notice.transferId;
      Object.assign(notice, {
        genealogyRequestId: id(3),
        animalId: id(4),
        itemIds: [],
        type: GENEALOGY_RECEIVED_NOTICE,
      });
      await expect(f.processor.work()).resolves.toEqual(outcomes);
      expect(
        f.tables.animal_transfers.get(id(3))?.inboundPushRevision,
      ).toBeUndefined();
      if (outcomes.length)
        expect(fence).toHaveBeenCalledWith(
          id(3),
          otpActor,
          id(4),
          activation,
          activation,
          f.session,
          f.connection,
        );
      else expect(fence).not.toHaveBeenCalled();
      if (current && cutoff === activation) {
        expect(f.send).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              genealogyRequestId: id(3),
              notificationId: id(2),
              recipientId: otpActor,
            },
          }),
        );
        await expect(f.processor.work()).resolves.toEqual([]);
        expect(f.send).toHaveBeenCalledTimes(1);
      } else expect(f.send).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['ANIMAL_GENEALOGY_ACCEPTED', true],
    ['ANIMAL_GENEALOGY_REJECTED', true],
    ['ANIMAL_GENEALOGY_ACCEPTED', false],
  ] as const)(
    'authorizes the genealogy decision %s only with a valid sender (%s)',
    async (type, current) => {
      const fence = jest.fn().mockResolvedValue(current);
      const f = pushFixture(activation, activation, {
        fenceDecisionPush: fence,
      } as unknown as MongoGenealogyRequests);
      const row = f.tables.notification_outbox.get(id(1))!;
      const notice = f.tables.notifications.get(id(2))!;
      delete row.transferId;
      delete notice.transferId;
      const genealogySibling = {
        relationship: 'SIBLING',
        sourceName: 'Luna',
        targetName: 'Thor',
      };
      Object.assign(row, {
        genealogyRequestId: id(3),
        pushProtocol: GENEALOGY_DECISION_PUSH_PROTOCOL,
      });
      Object.assign(notice, {
        type,
        animalId: id(4),
        genealogyRequestId: id(3),
        itemIds: [],
        genealogySibling,
      });
      await expect(f.processor.work()).resolves.toEqual([
        current ? 'ACCEPTED' : 'NOT_GRANTED',
      ]);
      await expect(f.processor.work()).resolves.toEqual([]);
      expect(fence).toHaveBeenCalledWith(
        id(3),
        otpActor,
        id(4),
        type,
        activation,
        f.session,
        f.connection,
      );
      expect(f.send).toHaveBeenCalledTimes(current ? 1 : 0);
      if (current)
        expect(f.send).toHaveBeenCalledWith(
          expect.objectContaining({
            data: {
              notificationId: id(2),
              genealogyRequestId: id(3),
              genealogyDecision: type,
              recipientId: otpActor,
              genealogySibling,
              genealogyMessage: { title: notice.title, body: notice.text },
            },
          }),
        );
    },
  );

  it('authorizes a direct sibling confirmation using the notice animal', async () => {
    const fence = jest.fn().mockResolvedValue(true);
    const f = pushFixture(activation, activation, {
      fenceSiblingAdditionPush: fence,
    } as unknown as MongoGenealogyRequests);
    const row = f.tables.notification_outbox.get(id(1))!;
    const notice = f.tables.notifications.get(id(2))!;
    delete row.transferId;
    delete notice.transferId;
    Object.assign(row, { pushProtocol: GENEALOGY_ADDITION_PUSH_PROTOCOL });
    const genealogySibling = {
      relationship: 'SIBLING',
      sourceName: 'Luna',
      targetName: 'Thor',
    };
    Object.assign(notice, {
      animalId: id(4),
      type: GENEALOGY_ADDITION_NOTICE,
      itemIds: [],
      genealogyAddition: { ...genealogySibling, relativeAnimalId: id(5) },
    });
    await expect(f.processor.work()).resolves.toEqual(['ACCEPTED']);
    expect(fence).toHaveBeenCalledWith(
      id(4),
      id(5),
      otpActor,
      activation,
      f.session,
      f.connection,
    );
    expect(f.send).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          notificationId: id(2),
          genealogyAdditionAnimalId: id(4),
          recipientId: otpActor,
          genealogySibling,
          genealogyMessage: { title: notice.title, body: notice.text },
        },
      }),
    );
  });

  it('filters old outbox and ready work even when they have the current protocol marker', async () => {
    const older = pushFixture('2026-10-29T12:00:00.001Z');
    expect(await older.processor.work()).toEqual([]);
    await expect(older.processor.expand(id(1))).rejects.toMatchObject({
      status: 503,
    });
    expect(older.send).not.toHaveBeenCalled();

    const f = pushFixture(activation);
    const {
      deliveryIds: [delivery],
    } = await f.processor.expand(id(1));
    delete f.tables.notification_push_deliveries.get(delivery)!.sourceCreatedAt;
    expect(await f.processor.work()).toEqual([]);
    expect(await f.processor.run(delivery)).toBe('NOT_GRANTED');
    expect(f.send).not.toHaveBeenCalled();
  });

  it.each([
    'EXPIRED',
    'REJECTED',
    'PROCESSING',
    'past-deadline',
    'different-recipient',
  ])(
    'skips an incoming delivery when the original request is %s',
    async (state) => {
      const f = pushFixture(activation);
      await f.processor.expand(id(1));
      const request = f.tables.animal_transfers.get(id(3))!;
      if (state === 'past-deadline') request.expiresAt = activation;
      else if (state === 'different-recipient') request.recipientId = id(500);
      else request.status = state;
      expect(await f.processor.work()).toEqual(['NOT_GRANTED']);
      expect(f.send).not.toHaveBeenCalled();
      expect(f.tables.notification_push_attempts.size).toBe(0);
      expect([...f.tables.notification_push_deliveries.values()][0].state).toBe(
        'SKIPPED',
      );
    },
  );

  it('fences the recipient request in the same session and keeps its business version', async () => {
    const f = pushFixture(activation);
    await expect(f.processor.work()).resolves.toEqual(['ACCEPTED']);
    expect(f.tables.animal_transfers.get(id(3))).toMatchObject({
      inboundPushRevision: 1,
      version: 1,
      status: 'PENDING',
    });
    expect(
      f.calls.find((call) => call.table === 'animal_transfers'),
    ).toMatchObject({
      action: 'updateOne',
      update: { $inc: { inboundPushRevision: 1 } },
      options: { session: f.session },
    });
  });

  it.each(['collections', 'topology', 'binding'] as const)(
    'fails closed before transactions when %s is unprepared',
    async (kind) => {
      const f = pushFixture();
      if (kind === 'collections') f.flags.missing = true;
      if (kind === 'topology') f.flags.standalone = true;
      if (kind === 'binding')
        Object.defineProperty(f.models[3], 'db', { value: {} });
      await expect(f.processor.work()).rejects.toMatchObject({ status: 503 });
      expect(f.connection.startSession).not.toHaveBeenCalled();
      expect(f.send).not.toHaveBeenCalled();
    },
  );
  it('uses one session and majority commit for fences, attempts, deliveries and responses', async () => {
    const f = pushFixture();
    await f.processor.work();
    for (const call of f.calls.filter((c) => c.action === 'transaction'))
      expect(call.filter).toMatchObject({
        readConcern: { level: 'snapshot' },
        readPreference: 'primary',
        writeConcern: { w: 'majority', wtimeoutMS: 10000 },
        maxCommitTimeMS: 5000,
        timeoutMS: 15000,
      });
    const writes = f.calls.filter((c) =>
      ['insert', 'updateOne', 'deleteOne'].includes(c.action),
    );
    for (const call of writes)
      expect(call.options).toMatchObject({ session: f.session });
    expect(
      writes.find((c) => c.table === 'notification_devices')?.update,
    ).toEqual({ $inc: { pushRevision: 1 } });
    expect(f.session.endSession).toHaveBeenCalledTimes(3);
    expect(
      JSON.stringify([...f.tables.notification_push_attempts.values()]),
    ).not.toMatch(/token|Private|keyHash/);
    expect(
      JSON.stringify([...f.tables.notification_push_deliveries.values()]),
    ).not.toMatch(/synthetic-token|Private|keyHash/);
  });
  it.each([
    'missing-claim',
    'bad-hash',
    'missing-notice',
    'wrong-owner',
    'bad-fence-counter',
  ] as const)('denies permission for %s', async (kind) => {
    const f = pushFixture();
    const {
      deliveryIds: [delivery],
    } = await f.processor.expand(id(1));
    if (kind === 'missing-claim') f.tables.notification_device_tokens.clear();
    if (kind === 'bad-hash')
      f.tables.notification_devices.get(id(10))!.token = 'modified-token';
    if (kind === 'missing-notice') f.tables.notifications.clear();
    if (kind === 'wrong-owner')
      f.tables.notification_push_deliveries.get(delivery)!.userId = id(500);
    if (kind === 'bad-fence-counter')
      f.tables.notification_devices.get(id(10))!.pushRevision =
        Number.MAX_SAFE_INTEGER;
    await expect(f.processor.run(delivery)).rejects.toMatchObject({
      status: 503,
    });
    expect(f.tables.notification_push_attempts.size).toBe(0);
    expect(f.send).not.toHaveBeenCalled();
  });
  it.each(['fence', 'attempt'] as const)(
    'does not send when %s cannot be persisted; simulated transaction rolls back',
    async (kind) => {
      const f = pushFixture();
      const {
        deliveryIds: [delivery],
      } = await f.processor.expand(id(1));
      if (kind === 'fence') f.flags.fenceMiss = true;
      else f.flags.failAttempt = true;
      await expect(f.processor.run(delivery)).rejects.toThrow();
      expect(f.tables.notification_push_attempts.size).toBe(0);
      expect(f.tables.notification_push_deliveries.get(delivery)?.state).toBe(
        'READY',
      );
      expect(
        f.tables.notification_devices.get(id(10))?.pushRevision,
      ).toBeUndefined();
      expect(f.send).not.toHaveBeenCalled();
    },
  );
  it('requires the prior persisted retryable rejection as well as READY before another permission', async () => {
    const f = pushFixture();
    f.send.mockResolvedValue('RETRYABLE_REJECTION');
    await f.processor.work();
    f.tables.notification_push_attempts.clear();
    f.advance();
    await expect(f.processor.work()).rejects.toMatchObject({ status: 503 });
    expect(f.send).toHaveBeenCalledTimes(1);
  });
  it('does not infer invalidation success if its token claim cannot be removed', async () => {
    const f = pushFixture();
    f.send.mockImplementation(() => {
      f.tables.notification_device_tokens.clear();
      return Promise.resolve('INVALID_TOKEN');
    });
    await expect(f.processor.work()).rejects.toThrow('inconsistent');
    expect(f.tables.notification_devices.get(id(10))?.state).toBe('ACTIVE');
    expect([...f.tables.notification_push_attempts.values()][0].state).toBe(
      'MAY_SEND',
    );
  });
  it('declares ordinary collections and indexes without TTL, automatic creation or retrospective protocol default', () => {
    for (const schema of [
      PushAttemptSchema,
      PushDeliverySchema,
      TransferOutboxSchema,
    ]) {
      expect(schema.get('autoCreate')).toBe(false);
      expect(schema.get('autoIndex')).toBe(false);
      expect(
        schema.indexes().some(([, o]) => o.expireAfterSeconds !== undefined),
      ).toBe(false);
    }
    expect(PushAttemptSchema.indexes()).toContainEqual([
      { deliveryId: 1, ordinal: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(
      TransferOutboxSchema.path('pushProtocol').options.default,
    ).toBeUndefined();
    expect(
      NotificationDeviceSchema.path('pushRevision').options.default,
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(MODULE_METADATA.IMPORTS, NotificationModule),
    ).not.toContain(NotificationPushPersistenceModule);
  });
});
