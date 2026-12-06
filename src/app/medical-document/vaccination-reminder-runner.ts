import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { vaccinationNoticeDay } from '../../context/medical-document/domain/vaccination-reminder-settings';
import { MongoVaccinationReminders } from '../../context/medical-document/infrastructure/persistence/mongo/mongo-vaccination-reminders';

const pageSize = 50;

@Injectable()
export class VaccinationReminderRunner
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(VaccinationReminderRunner.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopped = false;
  private day?: string;
  private after?: string;

  constructor(private readonly reminders: MongoVaccinationReminders) {}

  onModuleInit() {
    this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private schedule(delay: number) {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.running = this.runPage().finally(() => this.schedule(60_000));
    }, delay).unref();
  }

  private async runPage() {
    try {
      await this.reminders.backfill(pageSize);
      const day = vaccinationNoticeDay(new Date());
      if (!day || this.stopped) return;
      if (day !== this.day) {
        this.day = day;
        this.after = undefined;
      }
      const ids = await this.reminders.dueDocuments(day, pageSize, this.after);
      this.after = ids.length === pageSize ? ids[ids.length - 1] : undefined;
      for (const id of ids) {
        const now = new Date();
        if (this.stopped || vaccinationNoticeDay(now) !== day) return;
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
