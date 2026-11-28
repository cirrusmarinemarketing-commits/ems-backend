"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserAuthentication1788494000000 = void 0;
const BOOTSTRAP_ADMIN_ID = '00000000-0000-0000-0000-000000000001';
// bcrypt hash of 'ChangeMe123!' (cost 10) -- meant to be changed
// immediately via PATCH /user-access/users/:id.
const BOOTSTRAP_ADMIN_PASSWORD_HASH = '$2b$10$0PN9kWKdGR0hiKEr9HKeleG8f1WXlZjCq/qdLXbCbzWXAYa9Pr7Xm';
class UserAuthentication1788494000000 {
    constructor() {
        this.name = 'UserAuthentication1788494000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE core.users ADD COLUMN password_hash text;

      CREATE UNIQUE INDEX idx_team_members_user_id_unique ON hr.team_members (user_id) WHERE user_id IS NOT NULL;

      INSERT INTO core.users (id, external_subject, name, email, is_active, password_hash)
      VALUES ('${BOOTSTRAP_ADMIN_ID}', 'admin@cirrus.local', 'Bootstrap Admin', 'admin@cirrus.local', true, '${BOOTSTRAP_ADMIN_PASSWORD_HASH}')
      ON CONFLICT (id) DO NOTHING;

      UPDATE core.users SET password_hash = '${BOOTSTRAP_ADMIN_PASSWORD_HASH}'
      WHERE id = '${BOOTSTRAP_ADMIN_ID}' AND password_hash IS NULL;

      INSERT INTO core.user_roles (user_id, role_id)
      SELECT '${BOOTSTRAP_ADMIN_ID}', id FROM core.roles WHERE name = 'Owner'
      ON CONFLICT DO NOTHING;
    `);
    }
    async down(queryRunner) {
        // Deliberately does NOT remove the bootstrap admin user/role -- by the
        // time this would ever be reverted, other rows may already reference it
        // as created_by/assigned_by (the same reasoning reset-demo-data.ps1
        // documents for never deleting a core.users row). Only the additive
        // schema changes are reversed.
        await queryRunner.query(`
      DROP INDEX IF EXISTS hr.idx_team_members_user_id_unique;
      ALTER TABLE core.users DROP COLUMN IF EXISTS password_hash;
    `);
    }
}
exports.UserAuthentication1788494000000 = UserAuthentication1788494000000;
