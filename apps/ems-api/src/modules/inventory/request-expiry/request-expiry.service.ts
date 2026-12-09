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

  // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: One-Pass Audit,
  // Remediation & Completion"), Section 3: investigated this function
  // specifically for the previously observed live-`cirrus_db`
  // pending-Return-to-expired anomaly. Findings:
  // - No scheduled task, cron job, or `pg_cron` extension exists anywhere
  //   in this backend or on this Postgres instance that could call this
  //   function or otherwise flip a Return's status (confirmed: grepped
  //   every call site of expireStaleRequests() -- all are inline awaits
  //   from request-handling service methods, none from a `@Cron`/
  //   scheduled source; the three real `@nestjs/schedule` jobs in this
  //   codebase, low-stock-alert.scheduler.ts/attendance-photo-upload-
  //   cleanup.service.ts/auto-close-sessions.task.ts, do not touch
  //   inventory.returns at all; `pg_extension` on cirrus_db lists only
  //   plpgsql/pgcrypto/uuid-ossp, no pg_cron; no relevant Windows
  //   Scheduled Task exists either). This remains a purely lazy,
  //   on-read mechanism with no independent trigger of its own.
  // - `expires_at`/`now()` are both `timestamptz` -- Postgres compares
  //   timestamptz values on their absolute instant, not the session's
  //   local timezone setting, so no timezone-handling bug exists in this
  //   comparison itself.
  // - A real, confirmed gap: this UPDATE never recorded WHICH mechanism
  //   applied an expiry, or when it was detected -- `reviewed_by` and
  //   `reviewed_at` were both left NULL (confirmed directly against a
  //   real expired row in the immediately preceding round's own live
  //   `cirrus_db` read). That made an auto-expired row indistinguishable
  //   from one that inexplicably skipped review entirely. Fixed by
  //   setting `reviewed_at = now()` (the moment this lazy sweep detected
  //   and applied the expiry) while deliberately leaving `reviewed_by`
  //   NULL -- the combination (`status = 'expired' AND reviewed_by IS
  //   NULL AND reviewed_at IS NOT NULL`) is now a direct, queryable audit
  //   signal meaning "the automatic lazy-expiry sweep applied this,
  //   no human reviewed it", distinct from both a never-reviewed pending
  //   row (reviewed_at NULL) and a human reject/approve (reviewed_by set).
  // - Concurrency: this function issues a plain, single-statement
  //   `UPDATE ... WHERE status = 'pending' AND now() > expires_at` with
  //   no explicit row lock of its own. This is still safe against the
  //   other mutating paths in returns.service.ts (createReturn/
  //   approveReturn/editReturn/rejectReturn/cancelReturn), because every
  //   one of those now takes `pessimistic_write` on the same Return
  //   header row before changing its status (rejectReturn/cancelReturn
  //   were missing this entirely and are fixed in this same round, see
  //   returns.service.ts) -- Postgres's own MVCC UPDATE semantics make
  //   this statement block on, then re-evaluate its WHERE clause against,
  //   any row another transaction is concurrently holding a lock on, so
  //   it can never silently overwrite a status another in-flight
  //   transaction already changed. Verified directly, not only reasoned
  //   about -- see the new concurrent expiry/approval and expiry/edit
  //   integration tests.
  // - The originally observed anomaly (a pending Return on live
  //   `cirrus_db` flipping to 'expired' while no application process was
  //   running) remains **unexplained**: every mechanism checkable from
  //   this codebase and this machine has been ruled out above. No cause
  //   is invented here -- see the Phase 2 completion report's own
  //   dedicated section for this investigation's full, explicit
  //   statement of that limitation.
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
      UPDATE inventory.returns SET status = 'expired', reviewed_at = now()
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
