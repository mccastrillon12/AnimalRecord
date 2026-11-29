import { Inject, Injectable, Logger } from '@nestjs/common';
import { AcceptanceSelection } from '../domain/transfer-acceptance-preparation';
import { ItemCaptureIdentity } from '../domain/transfer-item-capture';
import { TransferAcceptanceStart } from './transfer-acceptance-start';

export const TRANSFER_ACCEPTANCE_PROGRESS = Symbol(
  'TransferAcceptanceProgress',
);

export interface TransferAcceptanceProgress {
  // Resume from persisted state. The identity grants no permission to resend a PUT.
  resume(item: ItemCaptureIdentity): Promise<void>;
}

@Injectable()
export class TransferAcceptanceExecution {
  private readonly logger = new Logger(TransferAcceptanceExecution.name);

  constructor(
    private readonly acceptance: TransferAcceptanceStart,
    @Inject(TRANSFER_ACCEPTANCE_PROGRESS)
    private readonly progress: TransferAcceptanceProgress,
  ) {}

  async start(input: AcceptanceSelection) {
    const receipt = await this.acceptance.start(input);
    try {
      for (const { itemId } of receipt.binding.selected) {
        await this.progress.resume({
          actorId: input.actorId,
          transferId: receipt.transferId,
          itemId,
        });
      }
    } catch {
      // Admission is already confirmed. The request service reads the saved
      // decision for the response, and the resumer picks up unfinished items.
      this.logger.warn({
        event: 'transfer-decision-progress-unconfirmed',
        transferId: receipt.transferId,
      });
    }
    return receipt;
  }
}
