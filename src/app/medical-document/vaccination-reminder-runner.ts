import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { vaccinationNoticeDay } from '../../context/medical-document/domain/vaccination-reminder-settings';
import { MongoVaccinationReminders } from '../../context/medical-document/infrastructure/persistence/mongo/mongo-vaccination-reminders';
import { MinuteRunner } from '../shared/minute-runner';

const pageSize = 50;

@Injectable()
export class VaccinationReminderRunner
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(VaccinationReminderRunner.name);
  private readonly runner = new MinuteRunner((stopped) =>
    this.runPage(stopped),
  );
  private day?: string;
  private after?: string;

  constructor(private readonly reminders: MongoVaccinationReminders) {}

  onModuleInit() {
    this.runner.start();
  }

  onModuleDestroy() {
    return this.runner.stop();
  }

  private async runPage(stopped: () => boolean) {
    try {
      await this.reminders.backfill(pageSize);
      const day = vaccinationNoticeDay(new Date());
      if (!day || stopped()) return;
      if (day !== this.day) {
        this.day = day;
        this.after = undefined;
      }
      const ids = await this.reminders.dueDocuments(day, pageSize, this.after);
      this.after = ids.length === pageSize ? ids[ids.length - 1] : undefined;
      for (const id of ids) {
        const now = new Date();
        if (stopped() || vaccinationNoticeDay(now) !== day) return;
        try {
          await this.reminders.publishDue(id, now);
        } catch {
          this.logger.warn('vaccination-reminder-publication-failed');
        }
      }
    } catch {
      this.logger.warn('vaccination-reminder-batch-unavailable');
    }
  }
}
