import { Schema } from 'mongoose';
import {
  TransferAnimalAge,
  TRANSFER_ITEM_STATUSES,
  TRANSFER_REQUEST_STATUSES,
  TransferRequestItem,
  TransferRequestRecord,
} from '../../../domain/transfer-request';
import {
  NOTIFICATION_TYPES,
  genealogyNoticeType,
  GENEALOGY_REMOVAL_NOTICE,
  GENEALOGY_ADDITION_NOTICE,
  NotificationRecord,
  VACCINATION_REMINDER_NOTICE,
  CALENDAR_REMINDER_NOTICE,
  DEWORMING_REMINDER_NOTICE,
} from '../../../../notification/domain/notification';
import {
  PUSH_PROTOCOL,
  TRANSFER_DECISION_PUSH_PROTOCOL,
  GENEALOGY_PUSH_PROTOCOLS,
  isGenealogyPush,
  isGenealogyRequestPush,
  VACCINATION_PUSH_PROTOCOL,
  CALENDAR_PUSH_PROTOCOL,
  DEWORMING_PUSH_PROTOCOL,
  PushOutbox,
} from '../../../../notification/domain/notification-push';
export const TRANSFER_REQUEST_MODEL = 'AnimalTransferRequest';
export const TRANSFER_REQUEST_ITEM_MODEL = 'AnimalTransferRequestItem';
export const TRANSFER_REQUEST_CLAIM_MODEL = 'AnimalTransferRequestClaim';
export const TRANSFER_NOTICE_MODEL = 'AnimalTransferNotice';
export const TRANSFER_OUTBOX_MODEL = 'AnimalTransferOutbox';
export const TRANSFER_EVENT_MODEL = 'AnimalTransferEvent';
export type RequestClaim = {
  _id: string;
  transferId: string;
  acceptanceOperationId?: string;
  captureStepRevision?: number;
};
export type TransferNotice = NotificationRecord;
export type TransferOutbox = PushOutbox;
export type TransferEvent = {
  _id: string;
  transferId: string;
  actorId?: string;
  type:
    | 'REQUEST_CREATED'
    | 'REQUEST_REJECTED'
    | 'REQUEST_EXPIRED'
    | 'REQUEST_ACCEPTANCE_STARTED'
    | 'ITEM_ACCEPTED';
  createdAt: string;
  version?: number;
  operationId?: string;
  itemId?: string;
  ownershipCommitId?: string;
};
const id = { type: String, required: true };
const options = (collection: string) => ({
  collection,
  autoCreate: false,
  autoIndex: false,
  versionKey: false as const,
});
export const TransferRequestSchema = new Schema<TransferRequestRecord>(
  {
    _id: id,
    senderId: id,
    senderName: String,
    recipientId: id,
    recipientName: String,
    reasonCode: id,
    reasonName: id,
    reasonComment: String,
    rejectionReasonCode: String,
    rejectionReasonName: String,
    rejectionComment: String,
    status: {
      type: String,
      enum: TRANSFER_REQUEST_STATUSES,
      required: true,
    },
    createdAt: id,
    expiresAt: String,
    expiredAt: String,
    animalCount: { type: Number, required: true },
    version: { type: Number, required: true },
    bodyHash: id,
    authorizationChallengeId: id,
    decidedAt: String,
    decisionOperationId: String,
    decisionExpectedVersion: Number,
    acceptanceStart: { type: Schema.Types.Mixed, required: false },
    captureStepRevision: Number,
    inboundPushRevision: Number,
    acceptedItemCount: Number,
  },
  options('animal_transfers'),
);
TransferRequestSchema.index({ senderId: 1, createdAt: -1, _id: -1 });
TransferRequestSchema.index({ recipientId: 1, createdAt: -1, _id: -1 });
TransferRequestSchema.index({ status: 1, expiresAt: 1, _id: 1 });
const TransferAnimalAgeSchema = new Schema<TransferAnimalAge>(
  {
    type: { type: String, enum: ['EXACT', 'APPROXIMATE'], required: true },
    months: Number,
    minMonths: Number,
    maxMonths: Number,
  },
  { _id: false },
);
export const TransferRequestItemSchema = new Schema<TransferRequestItem>(
  {
    _id: id,
    transferId: id,
    animalId: id,
    animalName: id,
    animalCode: id,
    animalBreed: String,
    animalSex: String,
    animalAge: { type: TransferAnimalAgeSchema },
    expectedOwnerId: id,
    expectedOwnershipVersion: { type: Number, required: true },
    status: {
      type: String,
      enum: TRANSFER_ITEM_STATUSES,
      required: true,
    },
    captureArchiveId: String,
    captureReservationEpoch: Number,
    captureStepRevision: Number,
    ownershipCommit: { type: Schema.Types.Mixed, required: false },
  },
  options('animal_transfer_items'),
);
TransferRequestItemSchema.index({ transferId: 1, animalId: 1 });
export const TransferRequestClaimSchema = new Schema<RequestClaim>(
  {
    _id: id,
    transferId: id,
    acceptanceOperationId: String,
    captureStepRevision: Number,
  },
  options('animal_transfer_active_items'),
);
TransferRequestClaimSchema.index({ transferId: 1 });
export const TransferNoticeSchema = new Schema<TransferNotice>(
  {
    _id: id,
    userId: id,
    transferId: {
      type: String,
      required: function (this: TransferNotice) {
        return (
          !genealogyNoticeType(this.type) &&
          this.type !== GENEALOGY_REMOVAL_NOTICE &&
          this.type !== GENEALOGY_ADDITION_NOTICE &&
          this.type !== VACCINATION_REMINDER_NOTICE &&
          this.type !== CALENDAR_REMINDER_NOTICE &&
          this.type !== DEWORMING_REMINDER_NOTICE
        );
      },
    },
    genealogyRequestId: {
      type: String,
      required: function (this: TransferNotice) {
        return genealogyNoticeType(this.type);
      },
    },
    animalId: {
      type: String,
      required: function (this: TransferNotice) {
        return (
          genealogyNoticeType(this.type) ||
          this.type === GENEALOGY_REMOVAL_NOTICE ||
          this.type === GENEALOGY_ADDITION_NOTICE ||
          this.type === VACCINATION_REMINDER_NOTICE ||
          this.type === DEWORMING_REMINDER_NOTICE
        );
      },
    },
    responderName: String,
    genealogyRemoval: { type: Schema.Types.Mixed },
    genealogyAddition: { type: Schema.Types.Mixed },
    genealogySibling: { type: Schema.Types.Mixed },
    vaccinationReminder: { type: Schema.Types.Mixed },
    calendarEventId: String,
    dewormingRecordId: String,
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    itemIds: { type: [String], required: true },
    title: id,
    text: id,
    createdAt: id,
    readAt: String,
    dismissedAt: String,
  },
  options('notifications'),
);
TransferNoticeSchema.index({ userId: 1, createdAt: -1, _id: -1 });
TransferNoticeSchema.index({ userId: 1, readAt: 1 });
export const TransferOutboxSchema = new Schema<TransferOutbox>(
  {
    _id: id,
    notificationId: id,
    userId: id,
    transferId: {
      type: String,
      required: function (this: TransferOutbox) {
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
      required: function (this: TransferOutbox) {
        return isGenealogyRequestPush(this.pushProtocol);
      },
    },
    status: {
      type: String,
      enum: ['PENDING', 'EXPANDING', 'EXPANDED'],
      required: true,
    },
    createdAt: id,
    attempts: { type: Number, required: true },
    pushProtocol: {
      type: String,
      enum: [
        'DEVICE_REVISION_V1',
        PUSH_PROTOCOL,
        TRANSFER_DECISION_PUSH_PROTOCOL,
        ...GENEALOGY_PUSH_PROTOCOLS,
        VACCINATION_PUSH_PROTOCOL,
        CALENDAR_PUSH_PROTOCOL,
        DEWORMING_PUSH_PROTOCOL,
      ],
    },
    cursor: String,
    revision: Number,
  },
  options('notification_outbox'),
);
TransferOutboxSchema.index({ status: 1, createdAt: 1, _id: 1 });
export const TransferEventSchema = new Schema<TransferEvent>(
  {
    _id: id,
    transferId: id,
    actorId: {
      type: String,
      required: function (this: TransferEvent) {
        return this.type !== 'REQUEST_EXPIRED';
      },
    },
    type: {
      type: String,
      enum: [
        'REQUEST_CREATED',
        'REQUEST_REJECTED',
        'REQUEST_EXPIRED',
        'REQUEST_ACCEPTANCE_STARTED',
        'ITEM_ACCEPTED',
      ],
      required: true,
    },
    createdAt: id,
    version: Number,
    operationId: String,
    itemId: String,
    ownershipCommitId: String,
  },
  options('animal_transfer_events'),
);
export const TRANSFER_REQUEST_MODELS = [
  { name: TRANSFER_REQUEST_MODEL, schema: TransferRequestSchema },
  { name: TRANSFER_REQUEST_ITEM_MODEL, schema: TransferRequestItemSchema },
  { name: TRANSFER_REQUEST_CLAIM_MODEL, schema: TransferRequestClaimSchema },
  { name: TRANSFER_NOTICE_MODEL, schema: TransferNoticeSchema },
  { name: TRANSFER_OUTBOX_MODEL, schema: TransferOutboxSchema },
  { name: TRANSFER_EVENT_MODEL, schema: TransferEventSchema },
];
