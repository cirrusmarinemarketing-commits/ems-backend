"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamMembersDeletePermission1788522000000 = void 0;
class TeamMembersDeletePermission1788522000000 {
    constructor() {
        this.name = 'TeamMembersDeletePermission1788522000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description)
      SELECT gen_random_uuid(), m.id, 'delete'::core.permission_action,
             'team_members.delete', 'Delete — Team Members'
      FROM core.modules m
      WHERE m.code = 'team_members'
      ON CONFLICT (code) DO NOTHING;

      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT rp.role_id, p.id
      FROM core.role_permissions rp
      JOIN core.permissions existing ON existing.id = rp.permission_id AND existing.code = 'team_members.update'
      JOIN core.permissions p ON p.code = 'team_members.delete'
      ON CONFLICT DO NOTHING;
    `);
    }
    async down(queryRunner) {
        // core.role_permissions.permission_id is ON DELETE CASCADE off
        // core.permissions, so removing the permission row alone is complete.
        await queryRunner.query(`
      DELETE FROM core.permissions WHERE code = 'team_members.delete';
    `);
    }
}
exports.TeamMembersDeletePermission1788522000000 = TeamMembersDeletePermission1788522000000;
