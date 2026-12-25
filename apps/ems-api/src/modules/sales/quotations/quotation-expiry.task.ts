import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

// Draft and Sent quotations become 'expired' once their valid_until date has passed
// (valid through that whole Bangkok day). Runs daily at 00:00 Asia/Bangkok and once at
// startup, so a midnight missed while the server was down is caught up.
@Injectable()
export class QuotationExpiryTask implements OnApplicationBootstrap {
  private readonly logger = new Logger(QuotationExpiryTask.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  onApplicationBootstrap() {
    void this.handleCron();
  }

  @Cron('0 0 * * *', { timeZone: 'Asia/Bangkok' })
  async handleCron() {
    try {
      await this.run();
    } catch (err) {
      this.logger.error(`Quotation expiry failed: ${(err as Error).message}`);
    }
  }

  async run(): Promise<{ id: string; number: string }[]> {
    const [rows]: [{ id: string; number: string }[], number] = await this.dataSource.query(
      `UPDATE sales.quotations
       SET status = 'expired', updated_at = now()
       WHERE status IN ('draft', 'sent')
         AND valid_until IS NOT NULL
         AND valid_until < (now() AT TIME ZONE 'Asia/Bangkok')::date
       RETURNING id, number`,
    );
    if (rows.length) this.logger.log(`Expired ${rows.length} quotation(s): ${rows.map((r) => r.number).join(', ')}`);
    return rows;
  }
}
