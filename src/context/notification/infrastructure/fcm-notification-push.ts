import { request } from 'node:https';
import { Logger } from '@nestjs/common';
import {
  CALENDAR_REMINDER_NOTICE,
  DEWORMING_REMINDER_NOTICE,
  GENEALOGY_ADDITION_NOTICE,
  VACCINATION_REMINDER_NOTICE,
} from '../domain/notification';
import {
  type NotificationPushProvider,
  type PushProviderResult,
  type TransferDecisionNotice,
  GENEALOGY_RECEIVED_NOTICE,
  TRANSFER_RECEIVED_NOTICE,
} from '../domain/notification-push';

type FcmReply = { status: number; body: string; retryAfter?: string };
type FcmPost = (url: URL, token: string, body: string) => Promise<FcmReply>;
const fcmErrorType = 'type.googleapis.com/google.firebase.fcm.v1.FcmError';
const transferDecisionTitle = {
  ANIMAL_TRANSFER_ACCEPTED: 'Transferencia aceptada',
  ANIMAL_TRANSFER_REJECTED: 'Transferencia rechazada',
  ANIMAL_TRANSFER_MIXED_RESULT: 'Transferencia aceptada parcialmente',
} satisfies Record<TransferDecisionNotice, string>;

// A raw request has no SDK retry or redirect. The timeout covers the full exchange.
const postOnce: FcmPost = (url, token, body) =>
  new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'POST',
        agent: false,
        signal: AbortSignal.timeout(8_000),
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
        },
      },
      (response) => {
        let text = '';
        let bytes = 0;
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => {
          bytes += Buffer.byteLength(chunk);
          if (bytes > 16_384)
            response.destroy(new Error('FCM reply exceeded the size limit'));
          else text += chunk;
        });
        response.once('error', reject);
        response.once('end', () => {
          if (!response.complete)
            return reject(new Error('Incomplete FCM reply'));
          resolve({
            status: response.statusCode ?? 0,
            body: text,
            retryAfter: response.headers['retry-after'],
          });
        });
      },
    );
    req.once('error', reject);
    req.end(body);
  });

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

function outcome(
  reply: FcmReply,
  now: number,
  observe?: (result: { messageId?: string; code?: string }) => void,
): PushProviderResult {
  let decoded: Record<string, unknown>;
  try {
    decoded = record(JSON.parse(reply.body));
  } catch {
    observe?.({});
    return 'UNKNOWN';
  }
  if (
    reply.status === 200 &&
    typeof decoded.name === 'string' &&
    /^projects\/[^/\s]+\/messages\/[^/\s]+$/.test(decoded.name)
  ) {
    observe?.({
      ...(/^projects\/[\w.-]+\/messages\/[\w.:%-]+$/.test(decoded.name) && {
        messageId: decoded.name,
      }),
    });
    return 'ACCEPTED';
  }
  const error = record(decoded.error);
  if (error.code !== reply.status) {
    observe?.({});
    return 'UNKNOWN';
  }
  const details = Array.isArray(error.details)
    ? (error.details as unknown[]).map(record)
    : [];
  const fcmCode = details.find(
    (entry) => entry['@type'] === fcmErrorType,
  )?.errorCode;
  const code = fcmCode ?? error.status;
  observe?.({
    ...(typeof code === 'string' && /^[A-Z_]{1,40}$/.test(code) && { code }),
  });
  if (
    reply.status === 404 &&
    error.status === 'NOT_FOUND' &&
    fcmCode === 'UNREGISTERED'
  )
    return 'INVALID_TOKEN';
  if (
    reply.status === 429 &&
    error.status === 'RESOURCE_EXHAUSTED' &&
    (fcmCode === 'QUOTA_EXCEEDED' ||
      details.some(
        (entry) =>
          entry['@type'] === 'type.googleapis.com/google.rpc.QuotaFailure',
      ))
  ) {
    const value = reply.retryAfter?.trim();
    const delay =
      value === undefined
        ? 0
        : /^\d+$/.test(value)
          ? Number(value) * 1000
          : Math.max(0, Date.parse(value) - now);
    if (!Number.isSafeInteger(delay) || delay > 366 * 86_400_000)
      return 'UNKNOWN';
    return {
      outcome: 'RETRYABLE_REJECTION',
      retryAfterMs: Math.max(60_000, delay),
    };
  }
  const permanent: Record<number, string> = {
    400: 'INVALID_ARGUMENT',
    401: 'UNAUTHENTICATED',
    403: 'PERMISSION_DENIED',
    404: 'NOT_FOUND',
  };
  return permanent[reply.status] && permanent[reply.status] === error.status
    ? 'PERMANENT_REJECTION'
    : 'UNKNOWN';
}

export class FcmNotificationPush {
  private readonly url: URL;
  private readonly logger = new Logger(FcmNotificationPush.name);
  constructor(
    projectId: string,
    private readonly accessToken: () => Promise<string | null | undefined>,
    private readonly post: FcmPost = postOnce,
    private readonly clock: () => number = Date.now,
  ) {
    this.url = new URL(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
    );
  }

  // Obtain credentials before touching the queue. A credential failure leaves pending work intact.
  async authorize(): Promise<NotificationPushProvider> {
    const bearer = await this.accessToken();
    if (!bearer) throw new Error('FCM access token is unavailable');
    return {
      send: async ({ token, animalCount, data }) => {
        if (
          [
            data.genealogyRequestId,
            data.genealogyAdditionAnimalId,
            data.transferId,
            data.vaccinationReminder,
            data.calendarEventId,
            data.dewormingReminder,
          ].filter(Boolean).length !== 1
        )
          throw new Error('A push requires one notification resource');
        const genealogy = Boolean(
          data.genealogyRequestId || data.genealogyAdditionAnimalId,
        );
        const vaccination = data.vaccinationReminder;
        const calendar = data.calendarEventId;
        const deworming = data.dewormingReminder;
        const count =
          animalCount === 1 ? '1 animal' : `${animalCount} animales`;
        const reply = await this.post(
          this.url,
          bearer,
          JSON.stringify({
            message: {
              token,
              notification: deworming
                ? {
                    title: 'Recordatorio de desparasitación',
                    body: deworming.text,
                  }
                : calendar
                  ? {
                      title: 'Recordatorio de agenda',
                      body: 'Abre tu agenda para consultar el evento.',
                    }
                  : vaccination
                    ? {
                        title: 'Recordatorio de vacunación',
                        body: 'Consulta la próxima dosis de tu animal.',
                      }
                    : genealogy
                      ? (data.genealogyMessage ?? {
                          title: 'Solicitud de parentesco',
                          body: 'Tienes una solicitud de parentesco pendiente.',
                        })
                      : data.transferDecision
                        ? {
                            title: transferDecisionTitle[data.transferDecision],
                            body: 'Abre Animal Record para consultar la decisión.',
                          }
                        : {
                            title: `¡Te acaban de transferir ${count}!`,
                            body:
                              animalCount === 1
                                ? 'Acéptalo y hazle seguimiento a su información.'
                                : 'Acéptalos y hazle seguimiento a su información.',
                          },
              data: {
                schemaVersion: '1',
                notificationId: data.notificationId,
                ...(deworming
                  ? {
                      type: DEWORMING_REMINDER_NOTICE,
                      animalId: deworming.animalId,
                      dewormingRecordId: deworming.recordId,
                    }
                  : calendar
                    ? {
                        type: CALENDAR_REMINDER_NOTICE,
                        calendarEventId: calendar,
                      }
                    : vaccination
                      ? { type: VACCINATION_REMINDER_NOTICE, ...vaccination }
                      : genealogy
                        ? {
                            ...(data.genealogyAdditionAnimalId
                              ? {
                                  type: GENEALOGY_ADDITION_NOTICE,
                                  animalId: data.genealogyAdditionAnimalId,
                                }
                              : {
                                  type:
                                    data.genealogyDecision ??
                                    GENEALOGY_RECEIVED_NOTICE,
                                  genealogyRequestId: data.genealogyRequestId,
                                }),
                            ...data.genealogySibling,
                          }
                        : {
                            type:
                              data.transferDecision ?? TRANSFER_RECEIVED_NOTICE,
                            transferId: data.transferId,
                          }),
              },
              android: {
                priority: 'HIGH',
                notification: {
                  channel_id: deworming
                    ? 'animal_vaccination'
                    : calendar
                      ? 'animal_calendar'
                      : vaccination
                        ? 'animal_vaccination'
                        : genealogy
                          ? 'animal_genealogy'
                          : 'animal_transfers',
                },
              },
              apns: {
                headers: { 'apns-push-type': 'alert', 'apns-priority': '10' },
                payload: { aps: { sound: 'default' } },
              },
            },
          }),
        );
        return outcome(
          reply,
          this.clock(),
          genealogy
            ? (result) => {
                this.logger.log({
                  event: 'genealogy-push-fcm-response',
                  notificationId: data.notificationId,
                  httpStatus: reply.status,
                  ...result,
                });
              }
            : undefined,
        );
      },
    };
  }
}
