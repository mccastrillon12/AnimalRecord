import {
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { MongoCalendarEvents } from '../../context/calendar/infrastructure/mongo-calendar-events';
import { AnimalModule } from '../animal/animal.module';
import { AuthModule } from '../auth/auth.module';
import { MinuteRunner } from '../shared/minute-runner';
import { CalendarController } from './calendar.controller';

@Module({ providers: [MongoCalendarEvents], exports: [MongoCalendarEvents] })
export class CalendarStorageModule {}

@Injectable()
class CalendarReminderRunner implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CalendarReminderRunner.name);
  private readonly runner = new MinuteRunner((stopped) =>
    this.runPage(stopped),
  );
  private after?: Awaited<ReturnType<MongoCalendarEvents['due']>>[number];

  constructor(private readonly events: MongoCalendarEvents) {}

  onModuleInit() {
    this.runner.start();
  }

  onModuleDestroy() {
    return this.runner.stop();
  }

  private async runPage(stopped: () => boolean) {
    try {
      await this.events.backfillDoses(new Date(), 50);
    } catch {
      this.logger.warn('calendar-dose-backfill-unavailable');
    }
    if (stopped()) return;
    try {
      const pageSize = 50;
      const due = await this.events.due(
        new Date().toISOString(),
        pageSize,
        this.after,
      );
      this.after = due.length === pageSize ? due[due.length - 1] : undefined;
      for (const row of due) {
        if (stopped()) return;
        try {
          await this.events.publish(row._id, new Date().toISOString());
        } catch {
          this.logger.warn('calendar-reminder-publication-failed');
        }
      }
    } catch {
      this.logger.warn('calendar-reminder-batch-unavailable');
    }
  }
}

@Module({
  imports: [AuthModule, AnimalModule, CalendarStorageModule],
  controllers: [CalendarController],
  providers: [CalendarReminderRunner],
})
export class CalendarModule {}
