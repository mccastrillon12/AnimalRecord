import { validate as isUuid } from 'uuid';
import { isCivilDate } from '../../shared/domain/civil-date';

export const GENEALOGY_PARTIAL_APPROVAL_NOTICE =
  'ANIMAL_GENEALOGY_APPROVAL_ACCEPTED' as const;
export const GENEALOGY_FINAL_DECISION_NOTICES = [
  'ANIMAL_GENEALOGY_ACCEPTED',
  'ANIMAL_GENEALOGY_REJECTED',
] as const;
export const GENEALOGY_SENDER_DECISION_NOTICES = [
  GENEALOGY_PARTIAL_APPROVAL_NOTICE,
  ...GENEALOGY_FINAL_DECISION_NOTICES,
] as const;
export const GENEALOGY_NOTICE_TYPES = [
  'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
  ...GENEALOGY_SENDER_DECISION_NOTICES,
  'ANIMAL_GENEALOGY_RESPONSE_ACCEPTED',
  'ANIMAL_GENEALOGY_RESPONSE_REJECTED',
  'ANIMAL_GENEALOGY_EXPIRED',
] as const;
export type GenealogyNoticeType = (typeof GENEALOGY_NOTICE_TYPES)[number];
export const GENEALOGY_REMOVAL_NOTICE =
  'ANIMAL_GENEALOGY_LINK_REMOVED' as const;
export const GENEALOGY_ADDITION_NOTICE = 'ANIMAL_GENEALOGY_LINK_ADDED' as const;
export type GenealogyBranchReference = {
  familyBranchId: string;
  actorName: string | null;
};
export type GenealogySiblingReference = {
  relationship: 'SIBLING';
  sourceName: string;
  targetName: string;
};
export type GenealogyAdditionReference =
  | GenealogyBranchReference
  | (GenealogySiblingReference & { relativeAnimalId: string });

export function isGenealogySibling(
  value: unknown,
): value is GenealogySiblingReference {
  return (
    !!value &&
    typeof value === 'object' &&
    'relationship' in value &&
    value.relationship === 'SIBLING' &&
    'sourceName' in value &&
    typeof value.sourceName === 'string' &&
    'targetName' in value &&
    typeof value.targetName === 'string'
  );
}

export function isGenealogySiblingAddition(
  reference?: GenealogyAdditionReference,
): reference is GenealogySiblingReference & { relativeAnimalId: string } {
  return (
    !!reference &&
    typeof reference === 'object' &&
    'relativeAnimalId' in reference &&
    isUuid(reference.relativeAnimalId) &&
    isGenealogySibling(reference)
  );
}
export const VACCINATION_REMINDER_NOTICE =
  'ANIMAL_VACCINATION_REMINDER' as const;
export const CALENDAR_REMINDER_NOTICE = 'CALENDAR_EVENT_REMINDER' as const;
export const DEWORMING_REMINDER_NOTICE = 'ANIMAL_DEWORMING_REMINDER' as const;
export type VaccinationReminderReference = {
  documentId: string;
  vaccinationId: string;
  nextDoseDate: string;
  daysBefore: number;
};
export function validVaccinationReminder(
  reference?: VaccinationReminderReference,
): reference is VaccinationReminderReference {
  return (
    !!reference &&
    isUuid(reference.documentId) &&
    typeof reference.vaccinationId === 'string' &&
    reference.vaccinationId.length > 0 &&
    typeof reference.nextDoseDate === 'string' &&
    isCivilDate(reference.nextDoseDate) &&
    Number.isSafeInteger(reference.daysBefore) &&
    reference.daysBefore >= 0
  );
}

export const NOTIFICATION_TYPES = [
  'TRANSFER_REQUEST_SENT',
  'TRANSFER_REQUEST_RECEIVED',
  'TRANSFER_REQUEST_REJECTED',
  'TRANSFER_ITEM_ACCEPTED',
  'ANIMAL_TRANSFER_PENDING',
  'ANIMAL_TRANSFER_RECEIVED',
  'ANIMAL_TRANSFER_ACCEPTED',
  'ANIMAL_TRANSFER_REJECTED',
  'ANIMAL_TRANSFER_RECIPIENT_ACCEPTED',
  'ANIMAL_TRANSFER_RECIPIENT_REJECTED',
  'ANIMAL_TRANSFER_MIXED_RESULT',
  'ANIMAL_TRANSFER_EXPIRED',
  ...GENEALOGY_NOTICE_TYPES,
  GENEALOGY_REMOVAL_NOTICE,
  GENEALOGY_ADDITION_NOTICE,
  VACCINATION_REMINDER_NOTICE,
  CALENDAR_REMINDER_NOTICE,
  DEWORMING_REMINDER_NOTICE,
] as const;
export const genealogyNoticeType = (
  type: string,
): type is GenealogyNoticeType =>
  GENEALOGY_NOTICE_TYPES.some((candidate) => candidate === type);

export type NotificationRecord = {
  _id: string;
  userId: string;
  transferId?: string;
  genealogyRequestId?: string;
  genealogyRemoval?: GenealogyBranchReference;
  genealogyAddition?: GenealogyAdditionReference;
  genealogySibling?: GenealogySiblingReference;
  responderName?: string | null;
  animalId?: string;
  vaccinationReminder?: VaccinationReminderReference;
  calendarEventId?: string;
  dewormingRecordId?: string;
  type: (typeof NOTIFICATION_TYPES)[number];
  itemIds: string[];
  title: string;
  text: string;
  createdAt: string;
  readAt?: string | null;
  dismissedAt?: string | null;
};
export type NotificationResponse = Omit<
  NotificationRecord,
  '_id' | 'userId' | 'dismissedAt' | 'readAt'
> & { id: string; readAt: string | null };
export type NotificationAfter = { at: string; id: string };
export interface NotificationStore {
  findOwned(userId: string, id: string): Promise<NotificationRecord | null>;
  list(
    userId: string,
    limit: number,
    after?: NotificationAfter,
  ): Promise<NotificationRecord[]>;
  unreadCount(userId: string): Promise<number>;
  markAllRead(userId: string, operationId: string, at: string): Promise<void>;
  markRead(
    userId: string,
    id: string,
    at: string,
  ): Promise<NotificationRecord | null>;
  markUnread(userId: string, id: string): Promise<NotificationRecord | null>;
  dismiss(userId: string, id: string, at: string): Promise<boolean>;
}
