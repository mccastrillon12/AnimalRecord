import {
  HttpException,
  Inject,
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model, STATES } from 'mongoose';
import { validate as isUuid, v5 as uuidV5 } from 'uuid';
import { createHash } from 'node:crypto';
import { DomainError } from '../../shared/domain/DomainError';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import {
  TRANSFER_NOTICE_MODEL,
  TRANSFER_OUTBOX_MODEL,
  TRANSFER_REQUEST_MODEL,
} from '../../animal-transfer/infrastructure/persistence/mongo/transfer-request.schema';
import type { TransferRequestRecord } from '../../animal-transfer/domain/transfer-request';
import { MongoGenealogyRequests } from '../../animal-genealogy/infrastructure/mongo-genealogy-requests';
import { MongoVaccinationReminders } from '../../medical-document/infrastructure/persistence/mongo/mongo-vaccination-reminders';
import { MongoCalendarEvents } from '../../calendar/infrastructure/mongo-calendar-events';
import { MongoDeworming } from '../../animal-deworming/mongo-deworming';
import {
  NotificationRecord,
  validVaccinationReminder,
  VACCINATION_REMINDER_NOTICE,
  CALENDAR_REMINDER_NOTICE,
  DEWORMING_REMINDER_NOTICE,
  GENEALOGY_ADDITION_NOTICE,
  GENEALOGY_FINAL_DECISION_NOTICES,
  isGenealogySibling,
  isGenealogySiblingAddition,
} from '../domain/notification';
import { DeviceRecord } from '../domain/notification-device';
import {
  NotificationPushStore,
  GENEALOGY_PUSH_ACTIVATION_FROM,
  GENEALOGY_PUSH_PROTOCOLS,
  GENEALOGY_ADDITION_PUSH_PROTOCOL,
  GENEALOGY_DECISION_PUSH_PROTOCOL,
  isGenealogyPush,
  isGenealogyRequestPush,
  GENEALOGY_RECEIVED_NOTICE,
  PUSH_ACTIVATION_FROM,
  PUSH_PROTOCOL,
  TRANSFER_RECEIVED_NOTICE,
  TRANSFER_DECISION_NOTICES,
  TRANSFER_DECISION_PUSH_PROTOCOL,
  type TransferDecisionNotice,
  VACCINATION_PUSH_PROTOCOL,
  CALENDAR_PUSH_PROTOCOL,
  DEWORMING_PUSH_PROTOCOL,
  PushAttempt,
  PushDelivery,
  PushGrant,
  PushOutcome,
  PushOutbox,
  PushProtocol,
  PushRetryPolicy,
} from '../domain/notification-push';
import {
  DeviceTokenClaim,
  NOTIFICATION_DEVICE_MODEL,
  NOTIFICATION_DEVICE_TOKEN_MODEL,
} from './mongo-notification-devices';
import {
  PUSH_ATTEMPT_MODEL,
  PUSH_DELIVERY_MODEL,
} from './notification-push.schema';

const unavailable = () =>
  new ServiceUnavailableException(
    'Push storage or transaction outcome could not be verified; no permission may be reconstructed',
  );
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const hex = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const integer = (n: unknown, minimum = 0): n is number =>
  Number.isSafeInteger(n) &&
  (n as number) >= minimum &&
  (n as number) < Number.MAX_SAFE_INTEGER;
const date = (s: unknown): s is string =>
  typeof s === 'string' &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString() === s;
const transferDecisionStatus = {
  ANIMAL_TRANSFER_ACCEPTED: 'ACCEPTED',
  ANIMAL_TRANSFER_REJECTED: 'REJECTED',
  ANIMAL_TRANSFER_MIXED_RESULT: 'PARTIALLY_ACCEPTED',
} satisfies Record<TransferDecisionNotice, TransferRequestRecord['status']>;
export const pushDeliveryId = (outboxId: string, installationId: string) =>
  uuidV5(
    `https://animalrecord.app/push/${outboxId}/${installationId}`,
    uuidV5.URL,
  );

@Injectable()
export class MongoNotificationPush implements NotificationPushStore {
  constructor(
    @InjectModel(TRANSFER_OUTBOX_MODEL)
    private readonly outbox: Model<PushOutbox>,
    @InjectModel(TRANSFER_NOTICE_MODEL)
    private readonly notices: Model<NotificationRecord>,
    @InjectModel(NOTIFICATION_DEVICE_MODEL)
    private readonly devices: Model<DeviceRecord>,
    @InjectModel(NOTIFICATION_DEVICE_TOKEN_MODEL)
    private readonly tokens: Model<DeviceTokenClaim>,
    @InjectModel(PUSH_DELIVERY_MODEL)
    private readonly deliveries: Model<PushDelivery>,
    @InjectModel(PUSH_ATTEMPT_MODEL)
    private readonly attempts: Model<PushAttempt>,
    @Optional()
    @Inject(PUSH_ACTIVATION_FROM)
    private readonly activeFrom?: string,
    @Optional()
    @InjectModel(TRANSFER_REQUEST_MODEL)
    private readonly requests?: Model<TransferRequestRecord>,
    @Optional()
    @Inject(GENEALOGY_PUSH_ACTIVATION_FROM)
    private readonly genealogyFrom?: string,
    @Optional()
    private readonly genealogy?: MongoGenealogyRequests,
    @Optional()
    private readonly vaccination?: MongoVaccinationReminders,
    @Optional()
    private readonly calendar?: MongoCalendarEvents,
    @Optional()
    private readonly deworming?: MongoDeworming,
  ) {}
  private eligibility(field: 'createdAt' | 'sourceCreatedAt') {
    const transfers = {
      pushProtocol: PUSH_PROTOCOL,
      ...(this.activeFrom ? { [field]: { $gte: this.activeFrom } } : {}),
    };
    const sources: Array<
      { pushProtocol: PushProtocol } & Partial<
        Record<typeof field, { $gte: string }>
      >
    > = [transfers];
    if (this.activeFrom && this.requests)
      sources.push({
        pushProtocol: TRANSFER_DECISION_PUSH_PROTOCOL,
        [field]: { $gte: this.activeFrom },
      });
    const genealogyFrom = this.genealogyFrom;
    if (genealogyFrom)
      for (const pushProtocol of GENEALOGY_PUSH_PROTOCOLS)
        sources.push({ pushProtocol, [field]: { $gte: genealogyFrom } });
    if (this.vaccination && this.activeFrom)
      sources.push({
        pushProtocol: VACCINATION_PUSH_PROTOCOL,
        [field]: { $gte: this.activeFrom },
      });
    if (this.calendar && this.activeFrom)
      sources.push({
        pushProtocol: CALENDAR_PUSH_PROTOCOL,
        [field]: { $gte: this.activeFrom },
      });
    if (this.deworming && this.activeFrom)
      sources.push({
        pushProtocol: DEWORMING_PUSH_PROTOCOL,
        [field]: { $gte: this.activeFrom },
      });
    return sources.length === 1 ? transfers : { $or: sources };
  }
  async pending(limit: number): Promise<string[]> {
    try {
      const rows = await this.outbox
        .find({
          ...this.eligibility('createdAt'),
          status: { $in: ['PENDING', 'EXPANDING'] },
        })
        .select({ _id: 1 })
        .sort({ createdAt: 1, _id: 1 })
        .limit(limit)
        .read('primary')
        .readConcern('majority')
        .maxTimeMS(5000)
        .lean()
        .exec();
      return rows.map((r) => r._id);
    } catch {
      throw unavailable();
    }
  }
  async ready(limit: number, at: string): Promise<string[]> {
    try {
      const rows = await this.deliveries
        .find({
          ...this.eligibility('sourceCreatedAt'),
          state: 'READY',
          nextAttemptAt: { $lte: at },
        })
        .select({ _id: 1 })
        .sort({ nextAttemptAt: 1, _id: 1 })
        .limit(limit)
        .read('primary')
        .readConcern('majority')
        .maxTimeMS(5000)
        .lean()
        .exec();
      return rows.map((r) => r._id);
    } catch {
      throw unavailable();
    }
  }
  private async transaction<T>(
    work: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    let session: ClientSession | undefined;
    try {
      const connection = this.outbox.db,
        db = connection.db;
      if (
        !db ||
        connection.readyState !== STATES.connected ||
        (this.activeFrom !== undefined &&
          (!date(this.activeFrom) || this.requests?.db !== connection)) ||
        [
          this.notices,
          this.devices,
          this.tokens,
          this.deliveries,
          this.attempts,
        ].some((m) => m.db !== connection)
      )
        throw unavailable();
      const hello = (await db
        .admin()
        .command(
          { hello: 1 },
          { readPreference: 'primary', timeoutMS: 5000 },
        )) as {
        setName?: unknown;
        isWritablePrimary?: unknown;
        logicalSessionTimeoutMinutes?: unknown;
        msg?: unknown;
      };
      if (
        typeof hello.setName !== 'string' ||
        !hello.setName ||
        hello.isWritablePrimary !== true ||
        typeof hello.logicalSessionTimeoutMinutes !== 'number' ||
        !Number.isFinite(hello.logicalSessionTimeoutMinutes) ||
        hello.logicalSessionTimeoutMinutes <= 0 ||
        hello.msg !== undefined
      )
        throw unavailable();
      const names = [
        'notification_outbox',
        'notifications',
        'notification_devices',
        'notification_device_tokens',
        'notification_push_deliveries',
        'notification_push_attempts',
        ...(this.activeFrom ? ['animal_transfers'] : []),
      ];
      const collections = await db
        .listCollections(
          {},
          { nameOnly: false, readPreference: 'primary', maxTimeMS: 5000 },
        )
        .toArray();
      if (
        names.some(
          (name) =>
            !collections.some(
              (c) =>
                c.name === name &&
                c.type === 'collection' &&
                c.options?.capped !== true &&
                !c.options?.timeseries,
            ),
        )
      )
        throw unavailable();
      session = await connection.startSession();
      const active = session;
      return await active.withTransaction(() => work(active), {
        readConcern: { level: 'snapshot' },
        readPreference: 'primary',
        writeConcern: { w: 'majority', wtimeoutMS: 10000 },
        maxCommitTimeMS: 5000,
        timeoutMS: 15000,
      });
    } catch (error) {
      if (error instanceof DomainError || error instanceof HttpException)
        throw error;
      throw unavailable();
    } finally {
      if (session) await session.endSession();
    }
  }
  private async source(
    outboxId: string,
    session: ClientSession,
  ): Promise<
    PushOutbox & {
      pushProtocol: PushProtocol;
      animalCount: number;
      animalId?: string;
      transferDecision?: TransferDecisionNotice;
      genealogyNotice?: NotificationRecord;
      vaccinationNotice?: NotificationRecord;
      calendarNotice?: NotificationRecord;
      dewormingNotice?: NotificationRecord;
    }
  > {
    const row = await this.outbox
      .findById(outboxId)
      .session(session)
      .lean()
      .exec();
    const protocol = row?.pushProtocol;
    const decision = protocol === TRANSFER_DECISION_PUSH_PROTOCOL;
    const genealogy = isGenealogyPush(protocol);
    const requestPush = isGenealogyRequestPush(protocol);
    const genealogyDecision = protocol === GENEALOGY_DECISION_PUSH_PROTOCOL;
    const genealogyAddition = protocol === GENEALOGY_ADDITION_PUSH_PROTOCOL;
    const vaccination = protocol === VACCINATION_PUSH_PROTOCOL;
    const calendar = protocol === CALENDAR_PUSH_PROTOCOL;
    const deworming = protocol === DEWORMING_PUSH_PROTOCOL;
    const cutoff = genealogy ? this.genealogyFrom : this.activeFrom;
    if (
      !row ||
      (protocol !== PUSH_PROTOCOL &&
        !decision &&
        !genealogy &&
        !vaccination &&
        !calendar &&
        !deworming) ||
      (genealogy && (!date(cutoff) || !this.genealogy)) ||
      (vaccination && (!date(cutoff) || !this.vaccination)) ||
      (calendar && (!date(cutoff) || !this.calendar)) ||
      (deworming && (!date(cutoff) || !this.deworming)) ||
      (decision && (!date(cutoff) || !this.requests)) ||
      !isUuid(row._id) ||
      !isUuid(row.notificationId) ||
      (requestPush
        ? !isUuid(row.genealogyRequestId ?? '') || row.transferId !== undefined
        : row.genealogyRequestId !== undefined ||
          (genealogyAddition || vaccination || calendar || deworming
            ? row.transferId !== undefined
            : !isUuid(row.transferId ?? ''))) ||
      !isUuid(row.userId) ||
      !['PENDING', 'EXPANDING', 'EXPANDED'].includes(row.status) ||
      !integer(row.revision) ||
      !date(row.createdAt) ||
      (cutoff !== undefined && row.createdAt < cutoff) ||
      (row.cursor !== undefined && !isUuid(row.cursor)) ||
      (row.status === 'PENDING' &&
        (row.revision !== 0 || row.cursor !== undefined))
    )
      throw unavailable();
    const notice = await this.notices
      .findOne({
        _id: row.notificationId,
        userId: row.userId,
        ...(genealogy
          ? {
              genealogyRequestId: row.genealogyRequestId ?? { $exists: false },
              type: genealogyDecision
                ? { $in: [...GENEALOGY_FINAL_DECISION_NOTICES] }
                : genealogyAddition
                  ? GENEALOGY_ADDITION_NOTICE
                  : GENEALOGY_RECEIVED_NOTICE,
            }
          : vaccination
            ? { type: VACCINATION_REMINDER_NOTICE }
            : calendar
              ? { type: CALENDAR_REMINDER_NOTICE }
              : deworming
                ? { type: DEWORMING_REMINDER_NOTICE }
                : {
                    transferId: row.transferId,
                    type: decision
                      ? { $in: [...TRANSFER_DECISION_NOTICES] }
                      : TRANSFER_RECEIVED_NOTICE,
                  }),
      })
      .session(session)
      .lean()
      .exec();
    if (
      !notice ||
      !Array.isArray(notice.itemIds) ||
      (genealogyAddition &&
        !isGenealogySiblingAddition(notice.genealogyAddition)) ||
      (genealogy &&
        notice.genealogySibling !== undefined &&
        !isGenealogySibling(notice.genealogySibling)) ||
      (genealogy &&
        (typeof notice.title !== 'string' ||
          typeof notice.text !== 'string')) ||
      vaccination !== validVaccinationReminder(notice.vaccinationReminder) ||
      (!vaccination && notice.vaccinationReminder !== undefined) ||
      (calendar
        ? !isUuid(notice.calendarEventId ?? '')
        : notice.calendarEventId !== undefined) ||
      (deworming
        ? !isUuid(notice.dewormingRecordId ?? '') ||
          typeof notice.text !== 'string'
        : notice.dewormingRecordId !== undefined) ||
      ((vaccination || deworming) && notice.genealogyRequestId !== undefined) ||
      (genealogy || vaccination || deworming
        ? notice.itemIds.length !== 0 ||
          !isUuid(notice.animalId ?? '') ||
          notice.transferId !== undefined
        : calendar
          ? notice.itemIds.length !== 0 ||
            notice.animalId !== undefined ||
            notice.transferId !== undefined ||
            notice.genealogyRequestId !== undefined
          : notice.itemIds.length === 0 ||
            notice.itemIds.some((id) => !isUuid(id)) ||
            notice.genealogyRequestId !== undefined)
    )
      throw unavailable();
    return {
      ...row,
      pushProtocol: protocol,
      animalCount: notice.itemIds.length,
      animalId: notice.animalId,
      ...(genealogy && { genealogyNotice: notice }),
      ...(vaccination && { vaccinationNotice: notice }),
      ...(calendar && { calendarNotice: notice }),
      ...(deworming && { dewormingNotice: notice }),
      transferDecision: decision
        ? TRANSFER_DECISION_NOTICES.find((type) => type === notice.type)
        : undefined,
    };
  }
  private fenceGenealogyPush(
    source: Awaited<ReturnType<MongoNotificationPush['source']>>,
    at: string,
    session: ClientSession,
  ) {
    const connection = this.outbox.db;
    const { animalId, genealogyRequestId, genealogyNotice, userId, createdAt } =
      source;
    if (!animalId || !genealogyNotice || !this.genealogy) throw unavailable();
    if (source.pushProtocol === GENEALOGY_ADDITION_PUSH_PROTOCOL) {
      const addition = genealogyNotice.genealogyAddition;
      if (!isGenealogySiblingAddition(addition)) throw unavailable();
      return this.genealogy.fenceSiblingAdditionPush(
        animalId,
        addition.relativeAnimalId,
        userId,
        createdAt,
        session,
        connection,
      );
    }
    if (!genealogyRequestId) throw unavailable();
    if (source.pushProtocol === GENEALOGY_DECISION_PUSH_PROTOCOL) {
      const type = GENEALOGY_FINAL_DECISION_NOTICES.find(
        (value) => value === genealogyNotice.type,
      );
      if (!type) throw unavailable();
      return this.genealogy.fenceDecisionPush(
        genealogyRequestId,
        userId,
        animalId,
        type,
        createdAt,
        session,
        connection,
      );
    }
    return this.genealogy.fencePendingPush(
      genealogyRequestId,
      userId,
      animalId,
      createdAt,
      at,
      session,
      connection,
    );
  }

  private genealogyPayload(
    source: Awaited<ReturnType<MongoNotificationPush['source']>>,
  ): Partial<PushGrant['data']> {
    const notice = source.genealogyNotice;
    if (!notice) return {};
    const addition = notice.genealogyAddition;
    const sibling = isGenealogySiblingAddition(addition)
      ? addition
      : notice.genealogySibling;
    const decision = GENEALOGY_FINAL_DECISION_NOTICES.find(
      (value) => value === notice.type,
    );
    return {
      ...(decision && { genealogyDecision: decision }),
      ...(notice.type === GENEALOGY_ADDITION_NOTICE && {
        genealogyAdditionAnimalId: notice.animalId,
      }),
      ...(sibling && {
        genealogySibling: {
          relationship: sibling.relationship,
          sourceName: sibling.sourceName,
          targetName: sibling.targetName,
        },
      }),
      ...((decision || sibling) && {
        genealogyMessage: { title: notice.title, body: notice.text },
      }),
    };
  }

  async expand(outboxId: string, pageSize: number) {
    return this.transaction(async (session) => {
      const row = await this.source(outboxId, session);
      if (row.status === 'EXPANDED') return { deliveryIds: [], done: true };
      const devices = await this.devices
        .find({
          userId: row.userId,
          state: 'ACTIVE',
          ...(row.cursor ? { _id: { $gt: row.cursor } } : {}),
        })
        .select({
          _id: 1,
          userId: 1,
          state: 1,
          provider: 1,
          revision: 1,
          tokenHash: 1,
        })
        .collation({ locale: 'simple' })
        .sort({ _id: 1 })
        .limit(pageSize + 1)
        .session(session)
        .lean()
        .exec();
      const page = devices.slice(0, pageSize),
        done = devices.length <= pageSize;
      let previous = row.cursor ?? '';
      const rows = page.map((device): PushDelivery => {
        if (
          !isUuid(device._id) ||
          device._id <= previous ||
          device.userId !== row.userId ||
          device.state !== 'ACTIVE' ||
          device.provider !== 'FCM' ||
          !integer(device.revision, 1) ||
          !hex(device.tokenHash)
        )
          throw unavailable();
        previous = device._id;
        return {
          _id: pushDeliveryId(row._id, device._id),
          pushProtocol: row.pushProtocol,
          sourceCreatedAt: row.createdAt,
          outboxId: row._id,
          notificationId: row.notificationId,
          ...(row.genealogyRequestId && {
            genealogyRequestId: row.genealogyRequestId,
          }),
          ...(row.transferId && { transferId: row.transferId }),
          userId: row.userId,
          installationId: device._id,
          deviceRevision: device.revision,
          tokenHash: device.tokenHash,
          state: 'READY',
          attempts: 0,
          nextAttemptAt: row.createdAt,
        };
      });
      if (rows.length)
        await this.deliveries.insertMany(rows, { session, ordered: true });
      const written = await this.outbox
        .updateOne(
          {
            _id: row._id,
            pushProtocol: row.pushProtocol,
            status: row.status,
            revision: row.revision,
          },
          {
            $set: {
              status: done ? 'EXPANDED' : 'EXPANDING',
              ...(page.length ? { cursor: previous } : {}),
            },
            $inc: { revision: 1 },
          },
          { session },
        )
        .exec();
      if (written.matchedCount !== 1 || written.modifiedCount !== 1)
        throw new ConflictError('Push expansion changed');
      return { deliveryIds: rows.map((r) => r._id), done };
    });
  }
  async grant(
    deliveryId: string,
    attemptId: string,
    at: string,
  ): Promise<PushGrant | null> {
    return this.transaction(async (session) => {
      const d = await this.deliveries
        .findById(deliveryId)
        .session(session)
        .lean()
        .exec();
      const genealogy = isGenealogyPush(d?.pushProtocol);
      const decision = d?.pushProtocol === TRANSFER_DECISION_PUSH_PROTOCOL;
      const vaccination = d?.pushProtocol === VACCINATION_PUSH_PROTOCOL;
      const calendar = d?.pushProtocol === CALENDAR_PUSH_PROTOCOL;
      const deworming = d?.pushProtocol === DEWORMING_PUSH_PROTOCOL;
      const cutoff = genealogy ? this.genealogyFrom : this.activeFrom;
      if (
        !d ||
        d.state !== 'READY' ||
        (d.pushProtocol !== PUSH_PROTOCOL &&
          !decision &&
          !genealogy &&
          !vaccination &&
          !calendar &&
          !deworming) ||
        ((genealogy || vaccination || calendar || deworming || decision) &&
          !cutoff)
      )
        return null;
      if (cutoff && (!date(d.sourceCreatedAt) || d.sourceCreatedAt < cutoff))
        return null;
      if (
        !isUuid(d._id) ||
        !isUuid(d.outboxId) ||
        !isUuid(d.installationId) ||
        d._id !== pushDeliveryId(d.outboxId, d.installationId) ||
        !integer(d.attempts) ||
        !integer(d.deviceRevision, 1) ||
        !hex(d.tokenHash) ||
        !date(d.nextAttemptAt) ||
        !date(at) ||
        !isUuid(attemptId)
      )
        throw unavailable();
      if (d.nextAttemptAt > at) return null;
      if (d.attempts === 0) {
        if (d.attemptId !== undefined || d.outcome !== undefined)
          throw unavailable();
      } else {
        if (
          !d.attemptId ||
          !isUuid(d.attemptId) ||
          d.outcome !== 'RETRYABLE_REJECTION'
        )
          throw unavailable();
        const rejection = await this.attempts
          .findOne({
            _id: d.attemptId,
            deliveryId: d._id,
            ordinal: d.attempts,
            state: 'RESPONDED',
            outcome: 'RETRYABLE_REJECTION',
          })
          .session(session)
          .lean()
          .exec();
        if (!rejection) throw unavailable();
      }
      const source = await this.source(d.outboxId, session);
      if (
        source.userId !== d.userId ||
        source.pushProtocol !== d.pushProtocol ||
        source.notificationId !== d.notificationId ||
        source.transferId !== d.transferId ||
        source.genealogyRequestId !== d.genealogyRequestId ||
        (cutoff !== undefined && source.createdAt !== d.sourceCreatedAt)
      )
        throw unavailable();
      const device = await this.devices
        .findOne({
          _id: d.installationId,
          userId: d.userId,
          revision: d.deviceRevision,
          tokenHash: d.tokenHash,
          state: 'ACTIVE',
          provider: 'FCM',
        })
        .select('+token')
        .session(session)
        .lean()
        .exec();
      if (!device) {
        await this.skip(d, session);
        return null;
      }
      if (
        typeof device.token !== 'string' ||
        !device.token ||
        hash(device.token) !== d.tokenHash ||
        (device.pushRevision !== undefined && !integer(device.pushRevision))
      )
        throw unavailable();
      const claim = await this.tokens
        .findOne({
          _id: d.tokenHash,
          installationId: d.installationId,
          revision: d.deviceRevision,
        })
        .session(session)
        .lean()
        .exec();
      if (!claim) throw unavailable();
      if (genealogy) {
        if (!(await this.fenceGenealogyPush(source, at, session))) {
          await this.skip(d, session);
          return null;
        }
      } else if (vaccination) {
        if (!source.vaccinationNotice || !this.vaccination) throw unavailable();
        const live = await this.vaccination.fencePush(
          source.vaccinationNotice,
          at,
          session,
          this.outbox.db,
        );
        if (!live) {
          await this.skip(d, session);
          return null;
        }
      } else if (calendar) {
        if (!source.calendarNotice || !this.calendar) throw unavailable();
        if (
          !(await this.calendar.fencePush(
            source.calendarNotice,
            at,
            session,
            this.outbox.db,
          ))
        ) {
          await this.skip(d, session);
          return null;
        }
      } else if (deworming) {
        if (!source.dewormingNotice || !this.deworming) throw unavailable();
        if (
          !(await this.deworming.fencePush(
            source.dewormingNotice,
            at,
            session,
            this.outbox.db,
          ))
        ) {
          await this.skip(d, session);
          return null;
        }
      } else if (decision) {
        if (!source.transferDecision || !this.requests) throw unavailable();
        const request = await this.requests
          .findOne({
            _id: d.transferId,
            senderId: d.userId,
            status: transferDecisionStatus[source.transferDecision],
          })
          .select({ _id: 1 })
          .session(session)
          .lean()
          .exec();
        if (!request) {
          await this.skip(d, session);
          return null;
        }
      } else if (this.activeFrom) {
        // Serialize permission with accept, reject and expire on the same header.
        const pending = await this.requests!.updateOne(
          {
            _id: d.transferId,
            recipientId: d.userId,
            createdAt: source.createdAt,
            animalCount: source.animalCount,
            status: 'PENDING',
            $or: [
              { expiresAt: { $exists: false } },
              { expiresAt: { $gt: at } },
            ],
          },
          { $inc: { inboundPushRevision: 1 } },
          { session },
        ).exec();
        if (pending.matchedCount === 0) {
          await this.skip(d, session);
          return null;
        }
        if (pending.matchedCount !== 1 || pending.modifiedCount !== 1)
          throw new ConflictError('Push request changed');
      }
      // A real write on the binding serializes this grant with rotation/logout.
      // A snapshot read, token existence or expired lease is not permission.
      const fenced = await this.devices
        .updateOne(
          {
            _id: d.installationId,
            userId: d.userId,
            revision: d.deviceRevision,
            tokenHash: d.tokenHash,
            state: 'ACTIVE',
          },
          { $inc: { pushRevision: 1 } },
          { session },
        )
        .exec();
      if (fenced.matchedCount !== 1 || fenced.modifiedCount !== 1)
        throw new ConflictError('Push device changed');
      const ordinal = d.attempts + 1;
      const granted = await this.deliveries
        .updateOne(
          { _id: d._id, state: 'READY', attempts: d.attempts },
          {
            $set: { state: 'MAY_SEND', attemptId },
            $unset: { outcome: '' },
            $inc: { attempts: 1 },
          },
          { session },
        )
        .exec();
      if (granted.matchedCount !== 1 || granted.modifiedCount !== 1)
        throw new ConflictError('Push delivery changed');
      await this.attempts.create(
        [
          {
            _id: attemptId,
            deliveryId,
            ordinal,
            state: 'MAY_SEND',
            grantedAt: at,
          },
        ],
        { session },
      );
      return {
        deliveryId,
        attemptId,
        ordinal,
        token: device.token,
        animalCount: source.animalCount,
        data: {
          notificationId: d.notificationId,
          ...(d.genealogyRequestId && {
            genealogyRequestId: d.genealogyRequestId,
          }),
          ...this.genealogyPayload(source),
          ...(d.transferId && { transferId: d.transferId }),
          ...(source.transferDecision && {
            transferDecision: source.transferDecision,
          }),
          ...(source.calendarNotice?.calendarEventId && {
            calendarEventId: source.calendarNotice.calendarEventId,
          }),
          ...(source.dewormingNotice?.dewormingRecordId && {
            dewormingReminder: {
              animalId: source.animalId!,
              recordId: source.dewormingNotice.dewormingRecordId,
              text: source.dewormingNotice.text,
            },
          }),
          ...(source.vaccinationNotice?.vaccinationReminder && {
            vaccinationReminder: {
              animalId: source.animalId!,
              documentId:
                source.vaccinationNotice.vaccinationReminder.documentId,
              vaccinationId:
                source.vaccinationNotice.vaccinationReminder.vaccinationId,
            },
          }),
          recipientId: d.userId,
        },
      };
    });
  }
  private async skip(
    delivery: PushDelivery,
    session: ClientSession,
  ): Promise<void> {
    const skipped = await this.deliveries
      .updateOne(
        { _id: delivery._id, state: 'READY', attempts: delivery.attempts },
        { $set: { state: 'SKIPPED' } },
        { session },
      )
      .exec();
    if (skipped.modifiedCount !== 1)
      throw new ConflictError('Push delivery changed');
  }
  async finish(
    grant: PushGrant,
    outcome: PushOutcome,
    at: string,
    policy: PushRetryPolicy,
  ): Promise<void> {
    await this.transaction(async (session) => {
      const d = await this.deliveries
        .findOne({
          _id: grant.deliveryId,
          state: 'MAY_SEND',
          attemptId: grant.attemptId,
          attempts: grant.ordinal,
        })
        .session(session)
        .lean()
        .exec();
      if (!d)
        throw new ConflictError(
          'Push response no longer matches its permission',
        );
      const retry =
        outcome === 'RETRYABLE_REJECTION' && d.attempts < policy.maxAttempts;
      const attempt = await this.attempts
        .updateOne(
          {
            _id: grant.attemptId,
            deliveryId: d._id,
            ordinal: d.attempts,
            state: 'MAY_SEND',
          },
          { $set: { state: 'RESPONDED', outcome, respondedAt: at } },
          { session },
        )
        .exec();
      if (attempt.matchedCount !== 1 || attempt.modifiedCount !== 1)
        throw new ConflictError('Push response was already recorded');
      const changed = await this.deliveries
        .updateOne(
          {
            _id: d._id,
            state: 'MAY_SEND',
            attemptId: grant.attemptId,
            attempts: d.attempts,
          },
          {
            $set: {
              state: retry ? 'READY' : 'RECORDED',
              outcome,
              ...(retry
                ? {
                    nextAttemptAt: new Date(
                      Date.parse(at) + policy.delayMs,
                    ).toISOString(),
                  }
                : {}),
            },
          },
          { session },
        )
        .exec();
      if (changed.matchedCount !== 1 || changed.modifiedCount !== 1)
        throw new ConflictError('Push delivery changed');
      if (outcome === 'INVALID_TOKEN') {
        // An old response cannot disable a rotated/reassigned token or account.
        const disabled = await this.devices
          .updateOne(
            {
              _id: d.installationId,
              userId: d.userId,
              revision: d.deviceRevision,
              tokenHash: d.tokenHash,
              state: 'ACTIVE',
            },
            {
              $set: { state: 'DISABLED', updatedAt: at },
              $inc: { revision: 1 },
              $unset: { token: '', tokenHash: '' },
            },
            { session },
          )
          .exec();
        if (disabled.modifiedCount === 1) {
          const removed = await this.tokens
            .deleteOne(
              {
                _id: d.tokenHash,
                installationId: d.installationId,
                revision: d.deviceRevision,
              },
              { session },
            )
            .exec();
          if (removed.deletedCount !== 1)
            throw new ConflictError('Push token assignment is inconsistent');
        }
      }
    });
  }
}
