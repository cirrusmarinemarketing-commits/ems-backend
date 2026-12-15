// Migration (Employee Salary Migration, Permission Verification and
// Backend API Validation, claude_prompt.txt v2 — Phase 3): permission
// setup only, deliberately split out from salary data migration so each
// can be applied and verified independently, per this round's explicit
// "Structure the migration so that permission setup can be applied and
// verified independently from salary data migration."
//
// (v221's first attempt combined this with the salary-data copy in one
// migration file/transaction; v221 was never run against any database,
// so splitting it now loses nothing and this file replaces it outright.)
//
// `hr.compensation`'s own controller (compensation.controller.ts) was,
// before v221, gated on the coarser `payroll.*` codes (domain 'office'
// per migration 1788507000000), but the live system was independently
// confirmed (v220's own authenticated API testing) to ALSO grant
// `payroll.read`/`payroll.export` to the Technician role -- meaning a
// Technician could pass a different employeeId to GET
// /compensation/current and successfully view another employee's salary,
// since that route's elevated-override check fell back to `payroll.read`.
// This directly contradicts the required authorization matrix
// ("Technician: View Own Salary Yes, View Other Salaries No, Manage
// Salaries No"). Rather than touch the broader, already-granted
// `payroll.*` codes (risking breaking whatever else Technician legitimately
// uses `payroll.read`/`.export` for -- this round's own explicit "Do not
// modify unrelated payroll.* permissions or remove existing grants"), this
// adds a new, narrowly-scoped `compensation` permission module with
// exactly two actions: `read` (view other employees' salary information
// and salary-management listing) and `create` (create new compensation
// records / change salary via a new effective-dated record) -- no
// `update`/`delete`, since hr.compensation is append-only by design and by
// DB trigger (trg_compensation_append_only), and this round's own Phase 3
// explicitly says not to introduce those "unless the existing architecture
// has a demonstrable requirement."
//
// Granted to exactly the roles named as salary managers: Owner, Admin,
// Manager, Accountant, and BOTH existing rows named 'HR Officer' (there is
// no role literally named "HR" anywhere in core.roles -- confirmed by
// grepping every migration's own role lists and the schema dump's actual
// `COPY core.roles` data; this round's own Phase 3 explicitly confirms
// "Grant the required permissions to both existing HR Officer role
// records. Do not create a new HR role." -- joining on r.name, as every
// other role grant in this codebase does, naturally covers both rows
// sharing that name regardless of their differing id/department_id).
//
// Idempotent: `WHERE NOT EXISTS`/`ON CONFLICT DO NOTHING` throughout, same
// pattern as the established precedent
// (1788499000000-WorkAssignmentsPermissionModule.ts) -- safe to re-run,
// and does not depend on, or get skipped by, anything about salary data.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompensationPermissionModule1788547000000 implements MigrationInterface {
  name = 'CompensationPermissionModule1788547000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.modules (id, code, name, description, sort_order)
      SELECT gen_random_uuid(), 'compensation', 'Compensation',
             'Employee salary/compensation records (hr.compensation) -- viewing another employee''s salary and creating a new effective-dated salary record. Separate from the coarser payroll.* codes so Technician/field accounts that happen to hold payroll.read/.export for other reasons cannot use that grant to view another employee''s salary.',
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
      WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'compensation');

      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'compensation.' || a.action,
             initcap(a.action) || ' — Compensation',
             'office'::core.permission_domain
      FROM core.modules m
      CROSS JOIN (VALUES ('read'), ('create')) AS a(action)
      WHERE m.code = 'compensation'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      CROSS JOIN core.permissions p
      WHERE r.name IN ('Owner', 'Admin', 'Manager', 'Accountant', 'HR Officer')
        AND p.code IN ('compensation.read', 'compensation.create')
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Removing the module cascades to its permissions
    // (core.permissions.module_id is ON DELETE CASCADE) and from there to
    // core.role_permissions (also ON DELETE CASCADE) -- a single delete is
    // sufficient and complete, and touches nothing in hr.compensation
    // itself.
    await queryRunner.query(`
      DELETE FROM core.modules WHERE code = 'compensation';
    `);
  }
}
