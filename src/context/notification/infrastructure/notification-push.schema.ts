import { Schema } from 'mongoose';
import {
  PUSH_PROTOCOL,
  TRANSFER_DECISION_PUSH_PROTOCOL,
  GENEALOGY_PUSH_PROTOCOLS,
  isGenealogyPush,
  isGenealogyRequestPush,
  VACCINATION_PUSH_PROTOCOL,
  CALENDAR_PUSH_PROTOCOL,
  DEWORMING_PUSH_PROTOCOL,
  PushAttempt,
  PushDelivery,
} from '../domain/notification-push';
export const PUSH_DELIVERY_MODEL = 'NotificationPushDelivery';
export const PUSH_ATTEMPT_MODEL = 'NotificationPushAttempt';
const id = { type: String, required: true };
const outcomes = [
  'ACCEPTED',
  'INVALID_TOKEN',
  'RETRYABLE_REJECTION',
  'PERMANENT_REJECTION',
  'UNKNOWN',
];
const options = (collection: string) => ({
  collection,
  autoCreate: false,
  autoIndex: false,
  versionKey: false as const,
});
export const PushDeliverySchema = new Schema<PushDelivery>(
  {
    _id: id,
    pushProtocol: {
      type: String,
      enum: [
        PUSH_PROTOCOL,
        TRANSFER_DECISION_PUSH_PROTOCOL,
        ...GENEALOGY_PUSH_PROTOCOLS,
        VACCINATION_PUSH_PROTOCOL,
        CALENDAR_PUSH_PROTOCOL,
        DEWORMING_PUSH_PROTOCOL,
      ],
    },
    sourceCreatedAt: String,
    outboxId: id,
    notificationId: id,
    transferId: {
      type: String,
      required: function (this: PushDelivery) {
        return (
          !isGenealogyPush(this.pushProtocol) &&
          this.pushProtocol !== VACCINATION_PUSH_PROTOCOL &&
          this.pushProtocol !== CALENDAR_PUSH_PROTOCOL &&
          this.pushProtocol !== DEWORMING_PUSH_PROTOCOL
        );
      },
    },
    genealogyRequestId: {
      type: String,
      required: function (this: PushDelivery) {
        return isGenealogyRequestPush(this.pushProtocol);
      },
    },
    userId: id,
    installationId: id,
    deviceRevision: { type: Number, required: true },
    tokenHash: id,
    state: {
      type: String,
      enum: ['READY', 'MAY_SEND', 'SKIPPED', 'RECORDED'],
      required: true,
    },
    attempts: { type: Number, required: true },
    nextAttemptAt: id,
    attemptId: String,
    outcome: { type: String, enum: outcomes },
  },
  options('notification_push_deliveries'),
);
PushDeliverySchema.index({ state: 1, nextAttemptAt: 1, _id: 1 });
export const PushAttemptSchema = new Schema<PushAttempt>(
  {
    _id: id,
    deliveryId: id,
    ordinal: { type: Number, required: true },
    state: { type: String, enum: ['MAY_SEND', 'RESPONDED'], required: true },
    grantedAt: id,
    respondedAt: String,
    outcome: { type: String, enum: outcomes },
  },
  options('notification_push_attempts'),
);
PushAttemptSchema.index({ deliveryId: 1, ordinal: 1 }, { unique: true });
