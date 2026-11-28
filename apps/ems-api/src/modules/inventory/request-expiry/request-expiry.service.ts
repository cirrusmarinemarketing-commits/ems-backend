import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: "A pending request older than 24 hours must
// become 'expired' and release its reservation, but it happens on read,
// not on a timer... Use the existing database logic for status changes."
//
// Verified live on a scratch database before writing this (not assumed):
// a plain `UPDATE ... SET status = 'expired' WHERE status = 'pending'`
// against requisitions/sales already fires the existing Round 1 trigger
// (inventory.requisitions_on_status_change / sales_on_status_change),
// which already treats 'expired' exactly like 'rejected' and releases
// the active reservation -- confirmed by checking the reservation flipped
// to 'released' and the available balance returned to its pre-reservation
// value. Returns never reserve stock at all (confirmed against the Round
// 1 migration -- no FIFO-reserve trigger on return_lines), so expiring a
// stale pending return needs no reservation step; the plain status flip
// is already correct for it too. No database change was needed, so none
// was made.
//
// Single shared function/service, called from every entry point Task 4
// names (requisitions, returns, sales, stock-reservations, stock-balances,
// dashboard) -- see each of those files' own call site for exactly where.
@Injectable()
export class RequestExpiryService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async expireStaleRequests(): Promise<void> {
    await this.dataSource.query(`
      UPDATE inventory.requisitions SET status = 'expired'
      WHERE status = 'pending' AND now() > expires_at;
    `);
    await this.dataSource.query(`
      UPDATE inventory.sales SET status = 'expired'
      WHERE status = 'pending' AND now() > expires_at;
    `);
    await this.dataSource.query(`
      UPDATE inventory.returns SET status = 'expired'
      WHERE status = 'pending' AND now() > expires_at;
    `);
    // claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: "expiry
    // on read (use the existing shared function)" -- a fourth statement
    // added here, same shape as the other three; inventory.
    // stock_adjustments_on_status_change already treats 'expired' exactly
    // like 'rejected' and releases the active reservation.
    await this.dataSource.query(`
      UPDATE inventory.stock_adjustments SET status = 'expired'
      WHERE status = 'pending' AND now() > expires_at;
    `);
  }
}
