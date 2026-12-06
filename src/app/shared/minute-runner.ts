export class MinuteRunner {
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private stopped = false;

  constructor(
    private readonly run: (stopped: () => boolean) => Promise<void>,
  ) {}

  start() {
    this.schedule(0);
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private schedule(delay: number) {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.running = this.run(() => this.stopped).finally(() =>
        this.schedule(60_000),
      );
    }, delay).unref();
  }
}
