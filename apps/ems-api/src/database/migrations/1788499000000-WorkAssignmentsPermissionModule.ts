// Migration (Job Parts & Operations redesign, Phase 1 — Authorization
// Hardening): seeds the RBAC surface for `hr.work_assignments`.
//
// Confirmed by direct inspection of the seeded data (core.modules /
// core.permissions / core.role_permissions) before writing this: no module
// exists for work_assignments today, and no existing module (work_orders,
// inventory, technician_reports) is a semantically honest fit for
// "employee-to-Work-Order/Project/Scheduled-Job/Task assignment records" —
// it is its own concept, not a sub-resource of any of those three. This
// migration adds exactly one new `core.modules` row and up to four
// `core.permissions` rows (read/create/update/delete), using only the
// existing `core.permission_action` enum values — no new action type is
// introduced, per the task's explicit rule. Granted to Owner/Admin/Manager
// only (mirroring exactly how those three roles hold full CRUD on
// `work_orders`/`inventory` today) — Staff/Accountant/Viewer get none: an
// ordinary technician's own assignments are already surfaced through
// `work-orders`/`job-parts`/`work-sessions` (which read `hr.work_assignments`
// server-side without requiring the caller to hold this permission), and a
// technician's own filtered `GET /work-assignments?teamMemberId=<self>`
// query is handled as a self-service case in the controller, not via this
// grant (see `work-assignments.controller.ts`).
//
// Written defensively (`ON CONFLICT DO NOTHING` throughout, and role ids
// resolved by name rather than hardcoded) so it is safe to re-run and safe
// against a database that already has some of this seeded by hand.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkAssignmentsPermissionModule1788499000000 implements MigrationInterface {
  name = 'WorkAssignmentsPermissionModule1788499000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.modules (id, code, name, description, sort_order)
      SELECT gen_random_uuid(), 'work_assignments', 'Work Assignments',
             'Employee-to-Work-Order/Project/Scheduled-Job/Task assignment records (hr.work_assignments) — the authoritative source for who is responsible for/can see a Work Order''s shared operational data',
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
      WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'work_assignments');

      INSERT INTO core.permissions (id, module_id, action, code, description)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'work_assignments.' || a.action,
             initcap(a.action) || ' — Work Assignments'
      FROM core.modules m
      CROSS JOIN (VALUES ('read'), ('create'), ('update'), ('delete')) AS a(action)
      WHERE m.code = 'work_assignments'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      CROSS JOIN core.permissions p
      WHERE r.name IN ('Owner', 'Admin', 'Manager')
        AND p.code IN ('work_assignments.read', 'work_assignments.create', 'work_assignments.update', 'work_assignments.delete')
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Removing the module cascades to its permissions (core.permissions.module_id
    // is ON DELETE CASCADE) and from there to core.role_permissions (also
    // ON DELETE CASCADE) — a single delete is sufficient and complete.
    await queryRunner.query(`
      DELETE FROM core.modules WHERE code = 'work_assignments';
    `);
  }
}
