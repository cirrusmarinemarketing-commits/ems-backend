"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkAssignmentsPermissionModule1788499000000 = void 0;
class WorkAssignmentsPermissionModule1788499000000 {
    constructor() {
        this.name = 'WorkAssignmentsPermissionModule1788499000000';
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
        // Removing the module cascades to its permissions (core.permissions.module_id
        // is ON DELETE CASCADE) and from there to core.role_permissions (also
        // ON DELETE CASCADE) — a single delete is sufficient and complete.
        await queryRunner.query(`
      DELETE FROM core.modules WHERE code = 'work_assignments';
    `);
    }
}
exports.WorkAssignmentsPermissionModule1788499000000 = WorkAssignmentsPermissionModule1788499000000;
