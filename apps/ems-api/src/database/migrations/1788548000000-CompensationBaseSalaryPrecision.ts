// Migration (Employee Salary Migration, Permission Verification and
// Backend API Validation, claude_prompt.txt v2 — Phase 2, "Preserve the
// exact salary value"): widens hr.compensation.base_salary from
// numeric(14,2) to numeric(14,3).
//
// The migration source, core.employees.salary, is numeric(10,3) -- 3
// decimal places. The destination, hr.compensation.base_salary, is
// numeric(14,2) -- only 2. Copying a source value with a nonzero
// thousandths digit into the 2-decimal destination would silently round
// it, which this round's own task explicitly forbids ("Do not silently
// round or truncate salary values"). Widening the scale from 2 to 3
// (keeping precision at 14, already far larger than needed) makes the
// destination able to hold the source's full precision exactly, so the
// salary-migration that follows this one (1788549000000) never needs to
// round anything.
//
// Safe, lossless, and backward-compatible:
// - Increasing a numeric column's scale is always a safe, non-rounding,
//   non-truncating ALTER in Postgres -- no existing value can lose
//   precision by gaining more room to the right of the decimal point
//   (confirmed hr.compensation has zero rows in both the schema dump and
//   a live production check reported in v220, so there is no existing
//   data at stake regardless, but the change is safe even if there were).
// - `chk_compensation_base_salary_nonnegative` (`base_salary >= 0`) is
//   unaffected -- the check has no scale/precision dependency.
// - `CompensationService`/`payroll-periods.service.ts` both read this
//   column via `Number(...)` on whatever string the pg driver returns
//   for a numeric type, which already handles any number of decimal
//   places; neither needed a code change for this.
// - Flutter (reference only, not modified) parses this value with
//   `double.tryParse`, which is equally precision-agnostic.
//
// compensation.entity.ts's own `scale: 2` metadata is updated in the same
// commit as this migration (not by this migration itself, which only
// touches the live schema -- `synchronize` is permanently false in this
// project, so the entity's precision/scale fields are documentation of
// the real column, not a generator of it, and must be kept in sync by
// hand).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompensationBaseSalaryPrecision1788548000000 implements MigrationInterface {
  name = 'CompensationBaseSalaryPrecision1788548000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE hr.compensation
        ALTER COLUMN base_salary TYPE numeric(14,3);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reverting scale 3 -> 2 CAN round existing values -- acceptable only
    // because this is a straight revert of this migration, matching the
    // column's original definition; not run as part of normal operation.
    await queryRunner.query(`
      ALTER TABLE hr.compensation
        ALTER COLUMN base_salary TYPE numeric(14,2);
    `);
  }
}
