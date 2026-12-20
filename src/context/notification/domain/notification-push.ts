// New requests opt in explicitly. Rows from the dormant generic queue stay isolated.
export const PUSH_PROTOCOL = 'TRANSFER_RECEIVED_V1' as const;
export const TRANSFER_DECISION_PUSH_PROTOCOL = 'TRANSFER_DECISION_V1' as const;
export const GENEALOGY_PUSH_PROTOCOL = 'GENEALOGY_RECEIVED_V1' as const;
export const GENEALOGY_DECISION_PUSH_PROTOCOL =
  'GENEALOGY_DECISION_V1' as const;
export const GENEALOGY_ADDITION_PUSH_PROTOCOL =
  'GENEALOGY_ADDITION_V1' as const;
export const GENEALOGY_REQUEST_PUSH_PROTOCOLS = [
  GENEALOGY_PUSH_PROTOCOL,
  GENEALOGY_DECISION_PUSH_PROTOCOL,
] as const;
export const GENEALOGY_PUSH_PROTOCOLS = [
  ...GENEALOGY_REQUEST_PUSH_PROTOCOLS,
  GENEALOGY_ADDITION_PUSH_PROTOCOL,
] as const;
export const isGenealogyRequestPush = (
  protocol: unknown,
): protocol is (typeof GENEALOGY_REQUEST_PUSH_PROTOCOLS)[number] =>
  GENEALOGY_REQUEST_PUSH_PROTOCOLS.some((value) => value === protocol);
export const isGenealogyPush = (
  protocol: unknown,
): protocol is (typeof GENEALOGY_PUSH_PROTOCOLS)[number] =>
  GENEALOGY_PUSH_PROTOCOLS.some((value) => value === protocol);
export const VACCINATION_PUSH_PROTOCOL = 'VACCINATION_REMINDER_V1' as const;
export const CALENDAR_PUSH_PROTOCOL = 'CALENDAR_EVENT_REMINDER_V1' as const;
export const DEWORMING_PUSH_PROTOCOL = 'DEWORMING_REMINDER_V1' as const;
export const TRANSFER_RECEIVED_NOTICE = 'ANIMAL_TRANSFER_RECEIVED' as const;
export const TRANSFER_DECISION_NOTICES = [
  'ANIMAL_TRANSFER_ACCEPTED',
  'ANIMAL_TRANSFER_REJECTED',
  'ANIMAL_TRANSFER_MIXED_RESULT',
] as const;
export type TransferDecisionNotice = (typeof TRANSFER_DECISION_NOTICES)[number];
export const GENEALOGY_RECEIVED_NOTICE =
  'ANIMAL_GENEALOGY_REQUEST_RECEIVED' as const;
export const PUSH_ACTIVATION_FROM = Symbol('PushActivationFrom');
export const GENEALOGY_PUSH_ACTIVATION_FROM = Symbol(
  'GenealogyPushActivationFrom',
);
export type PushProtocol =
  | typeof PUSH_PROTOCOL
  | typeof TRANSFER_DECISION_PUSH_PROTOCOL
  | (typeof GENEALOGY_PUSH_PROTOCOLS)[number]
  | typeof VACCINATION_PUSH_PROTOCOL
  | typeof CALENDAR_PUSH_PROTOCOL
  | typeof DEWORMING_PUSH_PROTOCOL;
export type PushOutbox = {
  _id: string;
  notificationId: string;
  userId: string;
  transferId?: string;
  genealogyRequestId?: string;
  status: 'PENDING' | 'EXPANDING' | 'EXPANDED';
  createdAt: string;
  attempts: number; // Legacy field; physical attempts live in separate rows.
  pushProtocol?: 'DEVICE_REVISION_V1' | PushProtocol;
  cursor?: string;
  revision?: number;
};
export type PushOutcome =
  | 'ACCEPTED'
  | 'INVALID_TOKEN'
  | 'RETRYABLE_REJECTION'
  | 'PERMANENT_REJECTION'
  | 'UNKNOWN';
export type PushDelivery = {
  _id: string;
  pushProtocol?: PushProtocol;
  sourceCreatedAt?: string;
  outboxId: string;
  notificationId: string;
  transferId?: string;
  genealogyRequestId?: string;
  userId: string;
  installationId: string;
  deviceRevision: number;
  tokenHash: string;
  state: 'READY' | 'MAY_SEND' | 'SKIPPED' | 'RECORDED';
  attempts: number;
  nextAttemptAt: string;
  attemptId?: string;
  outcome?: PushOutcome;
};
export type PushAttempt = {
  _id: string;
  deliveryId: string;
  ordinal: number;
  state: 'MAY_SEND' | 'RESPONDED';
  grantedAt: string;
  respondedAt?: string;
  outcome?: PushOutcome;
};
// Ephemeral return from a NEW, acknowledged permission transaction. Never stored
// with the raw token and never reconstructed from an existing attempt.
export type PushGrant = {
  deliveryId: string;
  attemptId: string;
  ordinal: number;
  token: string;
  animalCount: number;
  data: Readonly<{
    notificationId: string;
    transferId?: string;
    transferDecision?: TransferDecisionNotice;
    genealogyRequestId?: string;
    genealogyDecision?: (typeof GENEALOGY_FINAL_DECISION_NOTICES)[number];
    genealogyAdditionAnimalId?: string;
    genealogySibling?: GenealogySiblingReference;
    genealogyMessage?: { title: string; body: string };
    calendarEventId?: string;
    dewormingReminder?: { animalId: string; recordId: string; text: string };
    vaccinationReminder?: {
      animalId: string;
      documentId: string;
      vaccinationId: string;
    };
    recipientId: string;
  }>;
};
export type PushRetryPolicy = { maxAttempts: number; delayMs: number };
export type PushProviderResult =
  | PushOutcome
  | { outcome: 'RETRYABLE_REJECTION'; retryAfterMs: number };
export type PushProviderInput = Readonly<{
  attemptId: string;
  token: string;
  animalCount: number;
  data: PushGrant['data'];
}>;
export interface NotificationPushStore {
  pending(limit: number): Promise<string[]>;
  ready(limit: number, at: string): Promise<string[]>;
  expand(
    outboxId: string,
    pageSize: number,
  ): Promise<{
    deliveryIds: string[];
    done: boolean;
  }>;
  grant(
    deliveryId: string,
    attemptId: string,
    at: string,
  ): Promise<PushGrant | null>;
  finish(
    grant: PushGrant,
    outcome: PushOutcome,
    at: string,
    policy: PushRetryPolicy,
  ): Promise<void>;
}
export interface NotificationPushProvider {
  // One physical send only. No hidden SDK/transport retries. An adapter must
  // substantiate explicit rejections; timeout/exception is always UNKNOWN.
  send(input: PushProviderInput): Promise<PushProviderResult>;
}
import type {
  GENEALOGY_FINAL_DECISION_NOTICES,
  GenealogySiblingReference,
} from './notification';
