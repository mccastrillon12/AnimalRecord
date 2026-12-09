import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { MongoDeworming } from '../../context/animal-deworming/mongo-deworming';
import { vaccinationNoticeDay } from '../../context/medical-document/domain/vaccination-reminder-settings';
import { MinuteRunner } from '../shared/minute-runner';

const pageSize = 50;

@Injectable()
export class DewormingReminderRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DewormingReminderRunner.name);
  private readonly runner = new MinuteRunner((stopped) =>
    this.runPage(stopped),
  );
  private day?: string;
  private after?: string;

  constructor(private readonly records: MongoDeworming) {}

  onModuleInit() {
    this.runner.start();
  }

  onModuleDestroy() {
    return this.runner.stop();
  }

  private async runPage(stopped: () => boolean) {
    const day = vaccinationNoticeDay(new Date());
    if (!day || stopped()) return;
    if (this.day !== day) {
      this.day = day;
      this.after = undefined;
    }
    try {
      const ids = await this.records.dueRecords(day, pageSize, this.after);
      this.after = ids.length === pageSize ? ids[ids.length - 1] : undefined;
      for (const id of ids) {
        const now = new Date();
        if (stopped() || vaccinationNoticeDay(now) !== day) return;
        try {
          await this.records.publishDue(id, now);
        } catch {
          this.logger.warn('deworming-reminder-publication-failed');
        }
      }
    } catch {
      this.logger.warn('deworming-reminder-batch-unavailable');
    }
  }
}
