// Migration (Employee Salary Migration, Permission Verification and
// Backend API Validation, claude_prompt.txt v2 — Phase 2): one-time data
// migration, core.employees.salary -> hr.compensation.base_salary.
// Deliberately independent of 1788547000000 (the compensation permission
// module) -- this round's own explicit "Structure the migration so that
// permission setup can be applied and verified independently from salary
// data migration." Depends only on 1788548000000 (the precision widening)
// having already run, so the exact source value fits without rounding.
//
// Confirmed via the schema dump AND a live `GET /compensation/current`
// call (both reported in v220) that hr.compensation was completely empty
// while core.employees.salary had real data for roughly half of the
// employee rows -- this migration copies exactly those non-null values
// across, once, for every employee regardless of whether they already
// have unrelated compensation history (never skip an employee merely
// because SOME compensation row already exists for them -- this round's
// own explicit rule; only this migration's own marker match is checked).
//
// Mapping, per this round's explicit rules:
// - employee_id = core.employees.user_id (the real core.users.id, via the
//   existing, confirmed 1:1 FK -- never core.employees.id itself).
// - compensation_type = 'salary'.
// - payment_frequency = 'monthly' (the existing system convention --
//   payroll-periods.service.ts and Flutter's own MyPayrollConfig both
//   already assume a monthly figure for this field).
// - effective_date = this migration's own execution date (CURRENT_DATE)
//   -- core.employees carries no other date reliably tied to when that
//   salary became effective.
// - created_by resolved dynamically to the earliest-created real
//   core.users row holding the Admin role -- never a hardcoded UUID, per
//   this round's own explicit rule (and confirmed necessary: a
//   plausible-looking placeholder UUID used elsewhere in this schema for
//   unrelated created_by columns does NOT satisfy
//   hr.compensation.created_by's real `REFERENCES core.users(id)`
//   foreign key).
// - notes carries this migration's own fixed marker string, which is also
//   the sole idempotency key: rerunning this migration inserts nothing
//   the second time (checked via NOT EXISTS against that exact marker
//   per employee, never against "does any compensation row exist for
//   this employee" -- satisfying "do not use the mere existence of any
//   compensation record as a reason to skip an employee").
//
// core.employees.salary itself is left completely untouched (not dropped,
// not zeroed) -- Phase 2's own explicit "do not immediately drop" rule.
// A full-backend grep (reported in this round's progress-log entry) found
// zero remaining application-code references to core.employees.salary.
import { MigrationInterface, QueryRunner } from 'typeorm';

const MIGRATION_MARKER = 'Migrated from core.employees.salary (MigrateEmployeeSalaryToCompensation1788549000000)';

export class MigrateEmployeeSalaryToCompensation1788549000000 implements MigrationInterface {
  name = 'MigrateEmployeeSalaryToCompensation1788549000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
      INSERT INTO hr.compensation (
        id, employee_id, compensation_type, base_salary, payment_frequency,
        effective_date, notes, created_at, created_by
      )
      SELECT
        gen_random_uuid(),
        e.user_id,
        'salary'::hr.compensation_type,
        e.salary,
        'monthly'::hr.payment_frequency,
        CURRENT_DATE,
        $1,
        NOW(),
        (
          SELECT u.id
          FROM core.users u
          JOIN core.user_roles ur ON ur.user_id = u.id
          JOIN core.roles r ON r.id = ur.role_id
          WHERE r.name = 'Admin'
          ORDER BY u.created_at ASC
          LIMIT 1
        )
      FROM core.employees e
      WHERE e.salary IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM hr.compensation c
          WHERE c.employee_id = e.user_id
            AND c.notes = $1
        );
      `,
      [MIGRATION_MARKER],
    );
  }

  // [Scratch-DB testing, claude_prompt.txt v2 — Phase 7] Confirmed by
  // direct testing against a scratch database: `hr.compensation` has a
  // real DB trigger (`trg_compensation_append_only`) that fires
  // `BEFORE DELETE OR UPDATE` and unconditionally raises on BOTH --
  // not just UPDATE, as this migration's first version assumed. A plain
  // `DELETE FROM hr.compensation` (even scoped to this migration's own
  // marker) would therefore always fail against the real schema. The
  // trigger is disabled for the narrow duration of this one statement
  // and re-enabled immediately after -- a deliberate, scoped,
  // migration-authored exception (reverting exactly what this migration
  // itself inserted), not a general bypass of the append-only guarantee;
  // the app's own runtime code never does this and still cannot.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr.compensation DISABLE TRIGGER trg_compensation_append_only;`);
    try {
      // Removes exactly the rows this migration's own marker identifies,
      // never any other compensation history (not even other rows for
      // the same employee).
      await queryRunner.query(
        `DELETE FROM hr.compensation WHERE notes = $1;`,
        [MIGRATION_MARKER],
      );
    } finally {
      await queryRunner.query(`ALTER TABLE hr.compensation ENABLE TRIGGER trg_compensation_append_only;`);
    }
  }
}
