import { resolve } from 'node:path';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { Schema } from 'mongoose';
import {
  configuredNotificationPush,
  NotificationPushRunner,
} from '../../../src/app/notification/notification-push-runtime.module';
import { NotificationPushProcessor } from '../../../src/context/notification/application/notification-push';
import { FcmNotificationPush } from '../../../src/context/notification/infrastructure/fcm-notification-push';
import { pushFixture, pushNames } from '../fixtures/notification-push.fixture';
import { promotionTestId as id } from '../fixtures/media-promotion.fixture';
import {
  GENEALOGY_PUSH_ACTIVATION_FROM,
  GENEALOGY_PUSH_PROTOCOL,
  GENEALOGY_RECEIVED_NOTICE,
} from '../../../src/context/notification/domain/notification-push';
import { MongoGenealogyRequests } from '../../../src/context/animal-genealogy/infrastructure/mongo-genealogy-requests';
import { MongoRegisteredGenealogy } from '../../../src/context/animal-genealogy/infrastructure/mongo-registered-genealogy';

const at = '2026-10-29T12:00:00.000Z';
const enabledEnv = {
  TRANSFER_PUSH_ENABLED: 'true',
  TRANSFER_PUSH_FROM: at,
  TRANSFER_PUSH_FCM_PROJECT_ID: 'animalrecord-test',
  GOOGLE_APPLICATION_CREDENTIALS: resolve('synthetic-key.json'),
};
class SimulatedPushDatabase {}
const input = {
  attemptId: id(5),
  token: 'synthetic-device-token',
  animalCount: 2,
  data: { notificationId: id(2), transferId: id(3), recipientId: id(4) },
};
const successful = {
  status: 200,
  body: JSON.stringify({
    name: 'projects/animalrecord-test/messages/synthetic',
  }),
};
const rejection = (code: number, status: string, fcmCode?: string) => ({
  status: code,
  body: JSON.stringify({
    error: {
      code,
      status,
      details: fcmCode
        ? [
            {
              '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
              errorCode: fcmCode,
            },
          ]
        : [],
    },
  }),
});

function fixture(clock = () => Date.parse(at)) {
  const token = jest
    .fn<Promise<string | null>, []>()
    .mockResolvedValue('synthetic-oauth');
  const post = jest
    .fn<
      Promise<typeof successful & { retryAfter?: string }>,
      [URL, string, string]
    >()
    .mockResolvedValue(successful);
  const fcm = new FcmNotificationPush('animalrecord-test', token, post, clock);
  return { token, post, fcm };
}

describe('transfer push runtime and FCM HTTP v1 payload, no network', () => {
  it.each([
    ['ANIMAL_TRANSFER_ACCEPTED', 'Transferencia aceptada'],
    ['ANIMAL_TRANSFER_REJECTED', 'Transferencia rechazada'],
    ['ANIMAL_TRANSFER_MIXED_RESULT', 'Transferencia aceptada parcialmente'],
  ] as const)(
    'sends %s using the sender inbox ID',
    async (transferDecision, title) => {
      const f = fixture();
      const provider = await f.fcm.authorize();
      await expect(
        provider.send({ ...input, data: { ...input.data, transferDecision } }),
      ).resolves.toBe('ACCEPTED');
      const payload = JSON.parse(f.post.mock.calls[0][2]) as {
        message: { data: object };
      };
      expect(payload.message.data).toEqual({
        schemaVersion: '1',
        type: transferDecision,
        notificationId: id(2),
        transferId: id(3),
      });
      expect(payload.message).toMatchObject({
        notification: {
          title,
          body: 'Abre Animal Record para consultar la decisión.',
        },
        android: { notification: { channel_id: 'animal_transfers' } },
      });
    },
  );
  it.each([
    [
      'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
      'Vincular a Luna y Thor como hermanos',
    ],
    ['ANIMAL_GENEALOGY_ACCEPTED', 'Vínculo de hermanos establecido'],
    ['ANIMAL_GENEALOGY_REJECTED', 'Solicitud de parentesco rechazada'],
    ['ANIMAL_GENEALOGY_LINK_ADDED', 'Vínculo de hermanos establecido'],
  ] as const)(
    'keeps the sibling title, body and notice reference in FCM for %s',
    async (type, title) => {
      const f = fixture();
      const provider = await f.fcm.authorize();
      const genealogySibling = {
        relationship: 'SIBLING',
        sourceName: 'Luna',
        targetName: 'Thor',
      } as const;
      const direct = type === 'ANIMAL_GENEALOGY_LINK_ADDED';
      const notification = { title, body: 'Texto del aviso de genealogía.' };
      await expect(
        provider.send({
          ...input,
          data: {
            recipientId: id(4),
            notificationId: id(2),
            ...(direct
              ? { genealogyAdditionAnimalId: id(7) }
              : { genealogyRequestId: id(7) }),
            ...((type === 'ANIMAL_GENEALOGY_ACCEPTED' ||
              type === 'ANIMAL_GENEALOGY_REJECTED') && {
              genealogyDecision: type,
            }),
            genealogySibling,
            genealogyMessage: notification,
          },
        }),
      ).resolves.toBe('ACCEPTED');
      const payload = JSON.parse(f.post.mock.calls[0][2]) as {
        message: { data: object };
      };
      expect(payload.message.data).toEqual({
        schemaVersion: '1',
        type,
        notificationId: id(2),
        ...(direct ? { animalId: id(7) } : { genealogyRequestId: id(7) }),
        ...genealogySibling,
      });
      expect(payload.message).toMatchObject({
        notification,
        android: { notification: { channel_id: 'animal_genealogy' } },
      });
    },
  );
  it('opens the calendar with an event reference and keeps appointment details out of FCM', async () => {
    const f = fixture();
    const provider = await f.fcm.authorize();
    await expect(
      provider.send({
        ...input,
        animalCount: 0,
        data: {
          notificationId: id(2),
          recipientId: id(4),
          calendarEventId: id(7),
        },
      }),
    ).resolves.toBe('ACCEPTED');
    const payload = JSON.parse(f.post.mock.calls[0][2]) as { message: unknown };
    expect(payload.message).toMatchObject({
      data: {
        schemaVersion: '1',
        type: 'CALENDAR_EVENT_REMINDER',
        notificationId: id(2),
        calendarEventId: id(7),
      },
      android: { notification: { channel_id: 'animal_calendar' } },
      notification: {
        title: 'Recordatorio de agenda',
        body: 'Abre tu agenda para consultar el evento.',
      },
    });
  });
  it('keeps push opt-in and rejects incomplete environment configuration', () => {
    expect(configuredNotificationPush({})).toBeUndefined();
    expect(
      configuredNotificationPush({ TRANSFER_PUSH_ENABLED: 'false' }),
    ).toBeUndefined();
    expect(configuredNotificationPush(enabledEnv)?.providers).toContain(
      NotificationPushRunner,
    );
    expect(() =>
      configuredNotificationPush({
        ...enabledEnv,
        TRANSFER_PUSH_FROM: '2026-10-29',
      }),
    ).toThrow();
    expect(() =>
      configuredNotificationPush({
        ...enabledEnv,
        GOOGLE_APPLICATION_CREDENTIALS: '',
      }),
    ).toThrow();
  });

  it('sends one visible request to FCM with only the approved data', async () => {
    const f = fixture();
    expect(await (await f.fcm.authorize()).send(input)).toBe('ACCEPTED');
    expect(f.post).toHaveBeenCalledTimes(1);
    const [url, bearer, payload] = f.post.mock.calls[0];
    expect(url.href).toBe(
      'https://fcm.googleapis.com/v1/projects/animalrecord-test/messages:send',
    );
    expect(bearer).toBe('synthetic-oauth');
    expect(JSON.parse(payload)).toEqual({
      message: {
        token: input.token,
        notification: {
          title: '¡Te acaban de transferir 2 animales!',
          body: 'Acéptalos y hazle seguimiento a su información.',
        },
        data: {
          schemaVersion: '1',
          type: 'ANIMAL_TRANSFER_RECEIVED',
          notificationId: id(2),
          transferId: id(3),
        },
        android: {
          priority: 'HIGH',
          notification: { channel_id: 'animal_transfers' },
        },
        apns: {
          headers: { 'apns-push-type': 'alert', 'apns-priority': '10' },
          payload: { aps: { sound: 'default' } },
        },
      },
    });
    expect(payload).not.toContain(input.data.recipientId);
    expect(payload).not.toContain(input.attemptId);
  });

  it('routes genealogy push on its own cutoff and sends only generic text and routing data', async () => {
    expect(
      configuredNotificationPush(enabledEnv)?.providers,
    ).not.toContainEqual({
      provide: GENEALOGY_PUSH_ACTIVATION_FROM,
      useValue: at,
    });
    expect(
      configuredNotificationPush({ ...enabledEnv, GENEALOGY_PUSH_FROM: at })
        ?.providers,
    ).toContainEqual({ provide: GENEALOGY_PUSH_ACTIVATION_FROM, useValue: at });
    const f = fixture();
    const provider = await f.fcm.authorize();
    const data = {
      notificationId: id(2),
      genealogyRequestId: id(3),
      recipientId: id(4),
    };
    await expect(
      provider.send({ ...input, animalCount: 0, data }),
    ).resolves.toBe('ACCEPTED');
    const payload = f.post.mock.calls[0][2];
    expect(JSON.parse(payload)).toMatchObject({
      message: {
        notification: {
          title: 'Solicitud de parentesco',
          body: 'Tienes una solicitud de parentesco pendiente.',
        },
        android: { notification: { channel_id: 'animal_genealogy' } },
        apns: { headers: { 'apns-push-type': 'alert' } },
      },
    });
    expect(JSON.parse(payload)).toMatchObject({
      message: {
        data: {
          schemaVersion: '1',
          type: 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
          notificationId: id(2),
          genealogyRequestId: id(3),
        },
      },
    });
    expect(payload).not.toMatch(/transferId|recipientId|attemptId/);
    expect(payload).not.toContain(id(4));
  });

  it('sends a generic vaccination push with the route data', async () => {
    const f = fixture();
    const reference = {
      animalId: id(1),
      documentId: id(3),
      vaccinationId: 'vaccine-1',
    };
    await expect(
      (await f.fcm.authorize()).send({
        ...input,
        animalCount: 0,
        data: {
          notificationId: id(2),
          recipientId: id(4),
          vaccinationReminder: reference,
        },
      }),
    ).resolves.toBe('ACCEPTED');
    const payload = f.post.mock.calls[0][2];
    expect(JSON.parse(payload)).toMatchObject({
      message: {
        notification: { title: 'Recordatorio de vacunación' },
        android: { notification: { channel_id: 'animal_vaccination' } },
        data: {
          schemaVersion: '1',
          type: 'ANIMAL_VACCINATION_REMINDER',
          notificationId: id(2),
          ...reference,
        },
      },
    });
    expect(payload).not.toMatch(/recipientId|transferId|nextDoseDate/);
  });

  it.each([
    [rejection(404, 'NOT_FOUND', 'UNREGISTERED'), 'INVALID_TOKEN'],
    [rejection(404, 'NOT_FOUND'), 'PERMANENT_REJECTION'],
    [
      rejection(400, 'INVALID_ARGUMENT', 'INVALID_ARGUMENT'),
      'PERMANENT_REJECTION',
    ],
    [
      rejection(403, 'PERMISSION_DENIED', 'SENDER_ID_MISMATCH'),
      'PERMANENT_REJECTION',
    ],
    [rejection(503, 'UNAVAILABLE', 'UNAVAILABLE'), 'UNKNOWN'],
    [{ status: 502, body: '<html>error</html>' }, 'UNKNOWN'],
    [{ status: 200, body: '{}' }, 'UNKNOWN'],
  ] as const)(
    'classifies the structured reply %# without a second send',
    async (reply, expected) => {
      const f = fixture();
      f.post.mockResolvedValue(reply);
      await expect((await f.fcm.authorize()).send(input)).resolves.toBe(
        expected,
      );
      expect(f.post).toHaveBeenCalledTimes(1);
    },
  );

  it('persists Retry-After and increases the next delay after another explicit quota rejection', async () => {
    const mongo = pushFixture(at);
    let clock = Date.parse(at);
    const f = fixture(() => clock);
    const processor = new NotificationPushProcessor(
      mongo.store,
      await f.fcm.authorize(),
      { maxAttempts: 3, delayMs: 60_000 },
      () => new Date(clock),
    );
    const quota = rejection(429, 'RESOURCE_EXHAUSTED', 'QUOTA_EXCEEDED');
    f.post
      .mockResolvedValueOnce({ ...quota, retryAfter: '90' })
      .mockResolvedValueOnce({
        ...quota,
        retryAfter: 'Thu, 29 Oct 2026 12:02:40 GMT',
      })
      .mockResolvedValueOnce(successful);
    await expect(processor.work()).resolves.toEqual(['RETRYABLE_REJECTION']);
    clock += 89_999;
    await expect(processor.work()).resolves.toEqual([]);
    clock++;
    await expect(processor.work()).resolves.toEqual(['RETRYABLE_REJECTION']);
    expect(
      [...mongo.tables.notification_push_deliveries.values()][0].nextAttemptAt,
    ).toBe('2026-10-29T12:03:30.000Z');
    clock += 120_000;
    await expect(processor.work()).resolves.toEqual(['ACCEPTED']);
    expect(f.post).toHaveBeenCalledTimes(3);
  });

  it('records an uncertain transport failure without trying again or marking the inbox read', async () => {
    const mongo = pushFixture(at);
    const f = fixture();
    f.post.mockRejectedValue(new Error('private timeout error'));
    const processor = new NotificationPushProcessor(
      mongo.store,
      await f.fcm.authorize(),
      { maxAttempts: 3, delayMs: 60_000 },
      () => new Date(at),
    );
    await expect(processor.work()).resolves.toEqual(['UNKNOWN']);
    await expect(processor.work()).resolves.toEqual([]);
    expect(mongo.tables.notifications.get(id(2))?.readAt).toBeUndefined();
    expect(f.post).toHaveBeenCalledTimes(1);
  });

  it('mounts the real runtime with simulated dependencies, waits for credentials and stops cleanly', async () => {
    const mongo = pushFixture(at);
    const f = fixture();
    const connection = {
      models: {},
      model: (_name: string, schema: Schema) =>
        mongo.models.find(
          (_, index) =>
            pushNames[index] === (schema.get('collection') as string),
        ),
    };
    const connectionToken = getConnectionToken();
    const module = await Test.createTestingModule({
      imports: [
        {
          module: SimulatedPushDatabase,
          global: true,
          providers: [{ provide: connectionToken, useValue: connection }],
          exports: [connectionToken],
        },
        configuredNotificationPush(enabledEnv)!,
      ],
    })
      .overrideProvider(FcmNotificationPush)
      .useValue(f.fcm)
      .compile();
    f.token.mockResolvedValueOnce(null);
    jest.useFakeTimers({ now: Date.parse(at) - 1 });
    try {
      await module.init();
      await jest.advanceTimersByTimeAsync(0);
      expect(f.token).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(30_000);
      expect(mongo.tables.notification_push_attempts.size).toBe(0);
      await jest.advanceTimersByTimeAsync(30_000);
      expect(f.post).toHaveBeenCalledTimes(1);
      expect(mongo.tables.notification_push_attempts.size).toBe(1);
      expect(
        mongo.tables.animal_transfers.get(id(3))?.inboundPushRevision,
      ).toBe(1);
      await module.close();
      await jest.advanceTimersByTimeAsync(60_000);
      expect(f.token).toHaveBeenCalledTimes(2);
    } finally {
      await module.close();
      jest.useRealTimers();
    }
  });

  it('injects the genealogy store and dispatches at its cutoff before the transfer cutoff', async () => {
    const later = '2026-10-30T12:00:00.000Z';
    const mongo = pushFixture();
    const f = fixture();
    const row = mongo.tables.notification_outbox.get(id(1))!;
    delete row.transferId;
    Object.assign(row, {
      genealogyRequestId: id(3),
      pushProtocol: GENEALOGY_PUSH_PROTOCOL,
    });
    const notice = mongo.tables.notifications.get(id(2))!;
    delete notice.transferId;
    Object.assign(notice, {
      genealogyRequestId: id(3),
      animalId: id(4),
      itemIds: [],
      type: GENEALOGY_RECEIVED_NOTICE,
    });
    const fencePendingPush = jest.fn().mockResolvedValue(true);
    const connectionToken = getConnectionToken();
    const module = await Test.createTestingModule({
      imports: [
        {
          module: SimulatedPushDatabase,
          global: true,
          providers: [
            {
              provide: connectionToken,
              useValue: {
                models: {},
                model: (_name: string, schema: Schema) =>
                  mongo.models.find(
                    (_, index) => pushNames[index] === schema.get('collection'),
                  ),
              },
            },
          ],
          exports: [connectionToken],
        },
        configuredNotificationPush({
          ...enabledEnv,
          TRANSFER_PUSH_FROM: later,
          GENEALOGY_PUSH_FROM: at,
        })!,
      ],
    })
      .overrideProvider(FcmNotificationPush)
      .useValue(f.fcm)
      .overrideProvider(MongoRegisteredGenealogy)
      .useValue({})
      .overrideProvider(MongoGenealogyRequests)
      .useValue({ fencePendingPush })
      .compile();
    jest.useFakeTimers({ now: Date.parse(at) });
    try {
      await module.init();
      await jest.advanceTimersByTimeAsync(0);
      expect(fencePendingPush).toHaveBeenCalledTimes(1);
      expect(f.post).toHaveBeenCalledTimes(1);
      expect(mongo.tables.notification_push_attempts.size).toBe(1);
      expect(
        mongo.tables.animal_transfers.get(id(3))?.inboundPushRevision,
      ).toBeUndefined();
    } finally {
      await module.close();
      jest.useRealTimers();
    }
  });
});
