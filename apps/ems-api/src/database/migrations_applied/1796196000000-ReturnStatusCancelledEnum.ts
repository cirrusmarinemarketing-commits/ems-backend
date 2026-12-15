import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2 Finalization &
// Integration"), Section 2: adds 'cancelled' to the existing, shared
// inventory.request_status enum (also used by inventory.requisitions and
// inventory.sales) so a Return's creator can withdraw their own pending
// Return using the existing status model, per the task's own "Use the
// existing status model if it can represent cancellation safely"
// instruction -- confirmed safe before writing this migration:
// inventory.returns_on_status_change() (1796195000000) only branches on
// `IF NEW.status = 'approved' THEN ... END IF` with no ELSE, so a
// transition to any other status value, 'cancelled' included, is already
// the same safe no-op this function gives 'rejected'/'expired' today.
// Pending-capacity accounting (return-eligibility.util.ts,
// dashboard.service.ts, and the two return_lines triggers) all sum
// strictly `WHERE status = 'pending'` / `= 'approved'` allow-lists, not a
// not-equal-to-X blacklist, so a cancelled Return is automatically
// excluded from both without any further change.
//
// Split into its own migration, run and committed before any statement
// references the new value -- same established precedent as
// 1796190000000-ContainerOnlyReturnPolicyEnum.ts: `ALTER TYPE ... ADD
// VALUE` cannot run in the same transaction as a statement that uses the
// new value, and TypeORM runs each migration in its own transaction.
//
// Purely additive -- Requisition and Sale also share this enum type at
// the database level (same `inventory.request_status`), but nothing in
// this round makes either of them ever produce 'cancelled'; every
// existing value and every existing row is unchanged.
export class ReturnStatusCancelledEnum1796196000000 implements MigrationInterface {
  name = 'ReturnStatusCancelledEnum1796196000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE inventory.request_status ADD VALUE IF NOT EXISTS 'cancelled';`);
  }

  public async down(): Promise<void> {
    // Postgres has no `DROP VALUE` for enums -- same documented no-op
    // convention as 1796190000000-ContainerOnlyReturnPolicyEnum.ts's own
    // down(). Reverting this value, if ever required, is a deliberate,
    // separate, manually-reviewed operation (recreate the type after
    // confirming no row anywhere uses 'cancelled').
  }
}
