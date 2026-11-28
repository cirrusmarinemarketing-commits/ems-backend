// [Permission guard rollout — Phase 1, Stage 2] Fills the two genuine
// permission-code gaps found in Stage 1's live mapping (PROGRESS_LOG.md
// v80) while guarding the 75 previously-unguarded controllers — confirmed
// by direct inspection of core.modules/core.permissions/core.role_permissions
// before writing this, same as the work_assignments precedent
// (1788499000000-WorkAssignmentsPermissionModule.ts), whose exact shape
// this migration follows.
//
// 1. `team_members` — no module exists for hr.team_members at all today,
//    and no existing module is a semantically honest fit (team_members is
//    explicitly a different concept from user_access -- employee identity
//    vs. login identity, per this codebase's own established convention).
//    Confirmed via live grep that GET /team-members is called by 28
//    frontend files including Staff-facing ones (MyWorkPage.tsx,
//    JobPartsSection.tsx's "Requested By" column) -- Staff MUST retain
//    read access or this task breaks confirmed-live functionality.
//    Adds `read`/`create`/`update` only (no `delete` -- team-members.
//    controller.ts has no DELETE route by design: payroll/work-session FKs
//    reference hr.team_members with no cascade, so deactivate-via-PATCH is
//    the intentional pattern instead, per that controller's own comment).
//    Granted: Owner/Admin/Manager get all three (they manage the
//    workforce); Accountant/Viewer get `read` only (matches their existing
//    broad-read-only pattern across every other module); Staff gets `read`
//    only (matches confirmed live usage -- Staff never creates/edits
//    employee records, only reads them for name resolution/assignment
//    display).
//
// 2. `portal.delete` -- portal/access-tokens.controller.ts has a real
//    DELETE :id route, but the `portal` module only seeded
//    create/export/read/update (no delete) originally. Granted to
//    whoever already holds `portal.update` today (Owner/Admin/Manager) --
//    Staff only holds portal.create/.read and Accountant only holds
//    portal.read, neither should gain delete.
//
// Written defensively (`ON CONFLICT DO NOTHING` throughout, role ids
// resolved by name) so it's safe to re-run and safe against a database
// that already has some of this seeded by hand.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class PermissionGuardRolloutGaps1788503000000 implements MigrationInterface {
  name = 'PermissionGuardRolloutGaps1788503000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO core.modules (id, code, name, description, sort_order)
      SELECT gen_random_uuid(), 'team_members', 'Team Members',
             'Employee records (hr.team_members) -- the employee identity, distinct from core.users (the login identity)',
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
      WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'team_members');

      INSERT INTO core.permissions (id, module_id, action, code, description)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'team_members.' || a.action,
             initcap(a.action) || ' — Team Members'
      FROM core.modules m
      CROSS JOIN (VALUES ('read'), ('create'), ('update')) AS a(action)
      WHERE m.code = 'team_members'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      CROSS JOIN core.permissions p
      WHERE r.name IN ('Owner', 'Admin', 'Manager')
        AND p.code IN ('team_members.read', 'team_members.create', 'team_members.update')
      ON CONFLICT DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      CROSS JOIN core.permissions p
      WHERE r.name IN ('Accountant', 'Viewer', 'Staff')
        AND p.code = 'team_members.read'
      ON CONFLICT DO NOTHING;

      INSERT INTO core.permissions (id, module_id, action, code, description)
      SELECT gen_random_uuid(), m.id, 'delete'::core.permission_action,
             'portal.delete', 'Delete — Client Portal'
      FROM core.modules m
      WHERE m.code = 'portal'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      CROSS JOIN core.permissions p
      WHERE r.name IN ('Owner', 'Admin', 'Manager')
        AND p.code = 'portal.delete'
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Removing the team_members module cascades to its permissions
    // (core.permissions.module_id is ON DELETE CASCADE) and from there to
    // core.role_permissions (also ON DELETE CASCADE) -- a single delete is
    // sufficient and complete. portal.delete is removed separately since
    // its parent `portal` module is NOT being removed (it pre-existed).
    await queryRunner.query(`
      DELETE FROM core.modules WHERE code = 'team_members';
      DELETE FROM core.permissions WHERE code = 'portal.delete';
    `);
  }
}
