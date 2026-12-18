import type { ClientSession, Model } from 'mongoose';
import {
  TRANSFER_DECISION_NOTICES,
  TRANSFER_DECISION_PUSH_PROTOCOL,
  type PushOutbox,
} from '../../../../notification/domain/notification-push';
import { transferDecisionNotices } from '../../../domain/transfer-notices';
import type { TransferNotice } from './transfer-request.schema';

export async function saveTransferDecisionNotices(
  store: Model<TransferNotice>,
  session: ClientSession,
  ...input: Parameters<typeof transferDecisionNotices>
) {
  const notices = transferDecisionNotices(...input);
  await store.insertMany(notices, { session, ordered: true });
  const sender = notices.find(({ type }) =>
    TRANSFER_DECISION_NOTICES.some((decision) => decision === type),
  );
  if (!sender) return;
  await store.db.db!.collection<PushOutbox>('notification_outbox').insertOne(
    {
      _id: sender._id,
      notificationId: sender._id,
      transferId: sender.transferId,
      userId: sender.userId,
      status: 'PENDING',
      pushProtocol: TRANSFER_DECISION_PUSH_PROTOCOL,
      revision: 0,
      attempts: 0,
      createdAt: sender.createdAt,
    },
    { session },
  );
}
