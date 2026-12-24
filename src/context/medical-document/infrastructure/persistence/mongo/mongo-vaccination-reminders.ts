import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { type ClientSession, type Connection } from 'mongoose';
import { v5 as uuidV5 } from 'uuid';
import {
  FLOW_REQUIREMENTS,
  type FlowCollection,
} from '../../../../animal-transfer/domain/transfer-flow-mongo-requirements';
import { prepareTransferFlowStorage } from '../../../../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import {
  type NotificationRecord,
  VACCINATION_REMINDER_NOTICE,
  type VaccinationReminderReference,
} from '../../../../notification/domain/notification';
import {
  type PushOutbox,
  VACCINATION_PUSH_PROTOCOL,
} from '../../../../notification/domain/notification-push';
import {
  MedicalDocumentStatus,
  MedicalDocumentType,
  type MedicalDocumentPrimitiveType,
} from '../../../domain/medical-document';
import { ConflictError } from '../../../../shared/domain/errors/ConflictError';
import {
  vaccinationIntervalDay,
  vaccinationNoticeDay,
  vaccinationReminderDueDays,
} from '../../../domain/vaccination-reminder-settings';

const medicalDocuments: FlowCollection = {
  name: 'medical_documents',
  management: 'SHARED',
  indexes: [
    {
      id: 'VACCINATION_CALENDAR_BACKFILL',
      key: { status: 1, finalCategory: 1, id: 1 },
    },
    {
      id: 'VACCINATION_NOTICE_DAY',
      key: { vaccinationReminderDueDays: 1, id: 1 },
    },
    {
      id: 'VACCINATION_REMINDER_CARD',
      key: { 'vaccinationReminders.enabled': 1, id: 1 },
    },
  ],
};
const read = { collation: { locale: 'simple' }, maxTimeMS: 5_000 } as const;
const acceptedCard = {
  status: MedicalDocumentStatus.Accepted,
  finalCategory: MedicalDocumentType.VaccinationCard,
  calendarManaged: { $ne: true },
};
const transactions = {
  readPreference: 'primary',
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
} as const;
type Card = MedicalDocumentPrimitiveType & {
  vaccinationReminderFence?: number;
};
type CurrentAnimal = {
  id: string;
  name: string;
  ownerId: string;
  isActive?: boolean;
};

function noticeId(animalId: string, reference: VaccinationReminderReference) {
  return uuidV5(
    JSON.stringify([
      'vaccination-reminder',
      animalId,
      reference.documentId,
      reference.vaccinationId,
      reference.nextDoseDate,
      reference.daysBefore,
    ]),
    uuidV5.URL,
  );
}

function remindersForDay(card: Card, animalId: string, day: string) {
  const assignment = card.assignments?.find(
    (item) => item.animalId === animalId,
  );
  const notices: { reference: VaccinationReminderReference; name: string }[] =
    [];
  for (const settings of card.vaccinationReminders ?? []) {
    if (
      !settings.enabled ||
      settings.animalId !== animalId ||
      !assignment?.extractedItemIds.includes(settings.vaccinationId)
    )
      continue;
    const vaccine = card.validatedExtraction?.vaccinations?.find(
      ({ id }) => id === settings.vaccinationId,
    );
    if (vaccine?.nextDoseDate !== settings.nextDoseDate) continue;
    for (const daysBefore of settings.daysBefore) {
      if (vaccinationIntervalDay(settings.nextDoseDate, daysBefore) !== day)
        continue;
      notices.push({
        reference: {
          documentId: card.id,
          vaccinationId: settings.vaccinationId,
          nextDoseDate: settings.nextDoseDate,
          daysBefore,
        },
        name: vaccine.name,
      });
    }
  }
  return notices;
}

@Injectable()
export class MongoVaccinationReminders implements OnModuleInit {
  private readonly logger = new Logger(MongoVaccinationReminders.name);
  private prepared = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit() {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [medicalDocuments.name, 'notifications', 'notification_outbox'],
      this.logger,
      'vaccination-reminders',
      [medicalDocuments, ...FLOW_REQUIREMENTS],
    );
  }

  async backfill(limit: number) {
    const filter = {
      ...acceptedCard,
      'vaccinationReminders.enabled': true,
      vaccinationReminderDueDays: { $exists: false },
    };
    const cards = await this.cards().find(filter, read).limit(limit).toArray();
    for (const { id, version, ownerId, vaccinationReminders } of cards) {
      await this.cards().updateOne(
        { ...filter, id, version, ownerId },
        {
          $set: {
            vaccinationReminderDueDays: vaccinationReminderDueDays(
              vaccinationReminders ?? [],
            ),
          },
        },
        { writeConcern: { w: 'majority' } },
      );
    }
  }

  async dueDocuments(day: string, limit: number, after?: string) {
    const cards = await this.cards()
      .find(
        {
          ...acceptedCard,
          vaccinationReminderDueDays: day,
          ...(after && { id: { $gt: after } }),
        },
        {
          ...read,
          projection: { id: 1 },
          readPreference: 'primary',
          readConcern: { level: 'majority' },
        },
      )
      .sort({ id: 1 })
      .limit(limit)
      .toArray();
    return cards.map(({ id }) => id);
  }

  async publishDue(documentId: string, now: Date): Promise<void> {
    const day = vaccinationNoticeDay(now);
    if (!day) return;
    const at = now.toISOString();
    await this.connection.transaction(async (session) => {
      const current = await this.currentCard(documentId, session);
      if (!current) return;
      const { card, animal } = current;
      const due = remindersForDay(card, animal.id, day);
      const notices = this.db().collection<NotificationRecord>('notifications');
      const rows: NotificationRecord[] = [];
      for (const { reference, name } of due) {
        const id = noticeId(animal.id, reference);
        if (
          await notices.findOne(
            { _id: id },
            { session, projection: { _id: 1 } },
          )
        )
          continue;
        rows.push({
          _id: id,
          userId: animal.ownerId,
          animalId: animal.id,
          vaccinationReminder: reference,
          type: VACCINATION_REMINDER_NOTICE,
          itemIds: [],
          title: 'Recordatorio de vacunación',
          text: `Próxima dosis de ${name} para ${animal.name}: ${reference.nextDoseDate}.`,
          createdAt: at,
        });
      }
      if (!rows.length || !(await this.fence(current, session))) return;
      await notices.insertMany(rows, { session });
      await this.db()
        .collection<PushOutbox>('notification_outbox')
        .insertMany(
          rows.map((notice) => ({
            _id: notice._id,
            notificationId: notice._id,
            userId: notice.userId,
            status: 'PENDING',
            attempts: 0,
            revision: 0,
            pushProtocol: VACCINATION_PUSH_PROTOCOL,
            createdAt: at,
          })),
          { session },
        );
    }, transactions);
  }

  async fencePush(
    notice: NotificationRecord,
    at: string,
    session: ClientSession,
    connection: Connection,
  ) {
    if (connection !== this.connection || !session.inTransaction())
      throw new ServiceUnavailableException(
        'Vaccination push needs the application transaction',
      );
    const day = vaccinationNoticeDay(new Date(at));
    const reference = notice.vaccinationReminder;
    if (!day || !reference || !notice.animalId) return false;
    const current = await this.currentCard(reference.documentId, session);
    if (
      !current ||
      current.animal.id !== notice.animalId ||
      current.animal.ownerId !== notice.userId
    )
      return false;
    const due = remindersForDay(current.card, current.animal.id, day);
    if (
      noticeId(current.animal.id, reference) !== notice._id ||
      !due.some(
        (item) => noticeId(current.animal.id, item.reference) === notice._id,
      )
    )
      return false;
    if (!(await this.fence(current, session)))
      throw new ConflictError('The animal is not ready for vaccination push');
    return true;
  }

  private async currentCard(documentId: string, session: ClientSession) {
    const card = await this.cards().findOne(
      { id: documentId, ...acceptedCard },
      { ...read, session },
    );
    if (!card || card.animalIds.length !== 1) return null;
    const animal = await this.db()
      .collection<CurrentAnimal>('animals')
      .findOne(
        {
          id: card.animalIds[0],
          ownerId: card.ownerId,
          isActive: { $ne: false },
        },
        { ...read, session, projection: { id: 1, ownerId: 1, name: 1 } },
      );
    return animal ? { card, animal } : null;
  }

  private async fence(
    { card, animal }: { card: Card; animal: CurrentAnimal },
    session: ClientSession,
  ) {
    const owned = await this.db()
      .collection('animal_ownership_controls')
      .updateOne(
        {
          animalId: animal.id,
          ownerId: animal.ownerId,
          transferLock: { $exists: false },
          'activeWrites.0': { $exists: false },
        },
        { $inc: { vaccinationReminderFence: 1 } },
        { session },
      );
    if (owned.matchedCount !== 1) return false;
    const stable = await this.cards().updateOne(
      {
        id: card.id,
        ownerId: animal.ownerId,
        version: card.version,
        ...acceptedCard,
      },
      { $inc: { vaccinationReminderFence: 1 } },
      { session },
    );
    if (stable.matchedCount !== 1)
      throw new ConflictError('Vaccination card changed');
    return true;
  }

  private cards() {
    return this.db().collection<Card>(medicalDocuments.name);
  }

  private db() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException(
        'Vaccination reminder storage is unavailable',
      );
    return this.connection.db;
  }
}
