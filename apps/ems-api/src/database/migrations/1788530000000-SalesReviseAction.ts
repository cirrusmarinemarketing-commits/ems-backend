// Implement -- Quotation Permissions & Accepted Immutability (claude_prompt.txt,
// 2026-11-13): first of two migrations adding `sales.revise` (see
// 1788531000000-SalesRevisePermission.ts for the permission row itself).
//
// Found only by actually running the single-migration version of this change
// against a scratch database (never cirrus_db): `core.permissions` carries a
// plain UNIQUE index on (module_id, action) -- `idx_permissions_module_action`
// -- so a module can hold at most one permission per `core.permission_action`
// value. The `sales` module already has one permission for every existing
// value (`create`,`read`,`update`,`delete`,`approve`,`export` -- confirmed
// against the live data: sales.create/.read/.update/.delete/.approve/.export
// all already exist), so reusing any existing value for `sales.revise` (the
// original plan, on the theory that `action` is never read by any
// authorization code -- still true, but irrelevant to this constraint) is
// not just unnecessary, it is structurally impossible: it collides on this
// unique index. A 7th permission for one module needs a 7th action value.
//
// Split into its own migration, run and committed before the value is ever
// referenced, matching the one existing precedent for this exact situation
// in this codebase (1788486000000-EmployeeWorkManagementAndPayroll.ts, which
// adds `hr.payroll_status` 'calculated'/'reviewed' this same way): Postgres
// does not allow `ALTER TYPE ... ADD VALUE` and a statement that uses the new
// value to run in the same transaction. Confirmed empirically this round --
// the original single-migration version failed on exactly this unique-index
// collision when run against a scratch database loaded from
// schema_dump_37(with_data_v2).sql, which is what led to this split.
//
// This is schema DDL, which claude_prompt.txt's §10 only permits "if strictly
// necessary for the permission row" -- it is: without a 7th action value,
// `sales.revise` cannot be inserted at all, for the structural reason above,
// not a style preference.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalesReviseAction1788530000000 implements MigrationInterface {
  name = 'SalesReviseAction1788530000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE core.permission_action ADD VALUE IF NOT EXISTS 'revise';`);
  }

  public async down(): Promise<void> {
    // Postgres has no `DROP VALUE` for enums -- removing one requires
    // recreating the whole type (dropping and recreating
    // core.permission_action with every column that uses it converted
    // first), which is far outside this task's scope and would be unsafe to
    // attempt generically in down() without knowing every row safely lacks
    // 'revise'. If `sales.revise` is ever fully decommissioned, reverting
    // this specific enum value is a deliberate, separate, manually-reviewed
    // operation -- not something this migration attempts automatically.
  }
}
