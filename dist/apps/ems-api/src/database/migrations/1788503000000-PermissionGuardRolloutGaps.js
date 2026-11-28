"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PermissionGuardRolloutGaps1788503000000 = void 0;
class PermissionGuardRolloutGaps1788503000000 {
    constructor() {
        this.name = 'PermissionGuardRolloutGaps1788503000000';
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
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
exports.PermissionGuardRolloutGaps1788503000000 = PermissionGuardRolloutGaps1788503000000;
