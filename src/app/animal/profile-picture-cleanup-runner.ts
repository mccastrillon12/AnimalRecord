import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { MongoAnimalProfilePictures } from '../../context/animal/infrastructure/persistence/mongo/mongo-animal-profile-pictures';

@Injectable()
export class ProfilePictureCleanupRunner
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ProfilePictureCleanupRunner.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopped = false;

  constructor(private readonly pictures: MongoAnimalProfilePictures) {}

  onModuleInit() {
    this.schedule();
  }

  async onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private schedule() {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.running = this.pictures
        .cleanupDue(new Date())
        .catch(() =>
          this.logger.warn('Animal picture cleanup could not be processed'),
        )
        .finally(() => this.schedule());
    }, 30_000).unref();
  }
}
