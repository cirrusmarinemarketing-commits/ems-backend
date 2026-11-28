"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SalesRevisePermission1788531000000 = void 0;
class SalesRevisePermission1788531000000 {
    constructor() {
        this.name = 'SalesRevisePermission1788531000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'revise'::core.permission_action,
             'sales.revise', 'Revise — Sales',
             (SELECT domain FROM core.permissions WHERE code = 'sales.approve')
      FROM core.modules m
      WHERE m.code = 'sales'
      ON CONFLICT (code) DO NOTHING;
    `);
    }
    async down(queryRunner) {
        // Only removes the permission row if nothing has been granted against
        // it yet -- if a later migration or manual grant already attached a
        // role to this code, reverting this one must not silently orphan that
        // grant's foreign key. This migration's own up() never inserted a
        // role_permissions row, so there is nothing of its own to clean up
        // there either way.
        await queryRunner.query(`
      DELETE FROM core.permissions
      WHERE code = 'sales.revise'
        AND NOT EXISTS (
          SELECT 1 FROM core.role_permissions WHERE permission_id = core.permissions.id
        );
    `);
    }
}
exports.SalesRevisePermission1788531000000 = SalesRevisePermission1788531000000;
