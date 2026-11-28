import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { GenealogyRequests } from '../../context/animal-genealogy/application/genealogy-requests';

@Injectable()
export class GenealogyRequestExpirationRunner
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(GenealogyRequestExpirationRunner.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopped = false;

  constructor(private readonly requests: GenealogyRequests) {}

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
      this.running = this.requests
        .expireBatch()
        .catch(() =>
          this.logger.warn(
            'Pending genealogy request expirations could not be recorded',
          ),
        )
        .finally(() => this.schedule(60_000));
    }, delay).unref();
  }
}
