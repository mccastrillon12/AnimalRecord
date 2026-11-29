export const GENEALOGY_NOTICE_TYPES = [
  'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
  'ANIMAL_GENEALOGY_ACCEPTED',
  'ANIMAL_GENEALOGY_REJECTED',
  'ANIMAL_GENEALOGY_RESPONSE_ACCEPTED',
  'ANIMAL_GENEALOGY_RESPONSE_REJECTED',
  'ANIMAL_GENEALOGY_EXPIRED',
] as const;
export type GenealogyNoticeType = (typeof GENEALOGY_NOTICE_TYPES)[number];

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
  animalId?: string;
  type: (typeof NOTIFICATION_TYPES)[number];
  itemIds: string[];
  title: string;
  text: string;
  createdAt: string;
  readAt?: string | null;
};
export type NotificationResponse = Omit<
  NotificationRecord,
  '_id' | 'userId'
> & { id: string };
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
}
