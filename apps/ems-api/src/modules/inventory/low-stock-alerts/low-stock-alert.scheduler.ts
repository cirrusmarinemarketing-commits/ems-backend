import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LowStockAlertsService } from './low-stock-alerts.service';

// claude_prompt.txt ("v235", "Scheduling"): "checks the database-backed
// settings every minute... Do not use a fixed alert interval in a static
// @Cron() expression." The @Cron below is only the POLLING cadence (how
// often this process checks whether a run is due) -- it is intentionally
// static (EVERY_MINUTE), same shape as
// attendance-photo-upload-cleanup.service.ts's own @Cron(EVERY_5_MINUTES).
// The actual, user-configured alert interval (minute/hour/day,
// database-backed) never appears in this decorator at all -- it lives
// entirely in inventory.low_stock_alert_settings and is evaluated fresh
// inside claimDueRun() on every tick, so changing it through the API
// takes effect on the very next tick, with no redeploy.
@Injectable()
export class LowStockAlertScheduler {
  private readonly logger = new Logger(LowStockAlertScheduler.name);

  constructor(private readonly service: LowStockAlertsService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    await this.runTick();
  }

  // Split out from the @Cron wrapper, same established pattern this
  // codebase already uses (auto-close-sessions.task.ts's own run(),
  // attendance-photo-upload-cleanup.service.ts's own cleanup()) -- so
  // tests can invoke it directly and deterministically without waiting
  // on a real timer.
  async runTick(): Promise<void> {
    const claimed = await this.service.claimDueRun();
    if (!claimed) return;
    try {
      const result = await this.service.runAutomaticCheck();
      this.logger.log(`Low-stock automatic check complete: ${JSON.stringify(result)}`);
    } catch (error) {
      this.logger.error(`Low-stock automatic check failed: ${(error as Error).message}`);
    }
  }
}
