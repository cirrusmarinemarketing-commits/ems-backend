"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserAccessDeletePermission1788524000000 = void 0;
class UserAccessDeletePermission1788524000000 {
    constructor() {
        this.name = 'UserAccessDeletePermission1788524000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description)
      SELECT gen_random_uuid(), m.id, 'delete'::core.permission_action,
             'user_access.delete', 'Delete — User Access'
      FROM core.modules m
      WHERE m.code = 'user_access'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM core.roles r
      JOIN core.permissions p ON p.code = 'user_access.delete'
      WHERE r.name IN ('Owner', 'Admin')
      ON CONFLICT DO NOTHING;
    `);
    }
    async down(queryRunner) {
        // Does NOT delete the permission row itself: on live cirrus_db this
        // code predates this migration entirely (see header comment) and is
        // already held by a role (Accountant) this migration never touched --
        // deleting it here would be reverting something this migration didn't
        // do. Only the two grants this migration's own up() added are removed.
        await queryRunner.query(`
      DELETE FROM core.role_permissions
      WHERE permission_id = (SELECT id FROM core.permissions WHERE code = 'user_access.delete')
        AND role_id IN (SELECT id FROM core.roles WHERE name IN ('Owner', 'Admin'));
    `);
    }
}
exports.UserAccessDeletePermission1788524000000 = UserAccessDeletePermission1788524000000;
