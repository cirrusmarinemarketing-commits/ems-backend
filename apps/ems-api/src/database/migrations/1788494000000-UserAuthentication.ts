// Migration (DATABASE_V3.md §38): User Authentication & Employee
// Onboarding. core.users gains password_hash (bcrypt, nullable -- a user
// can exist with no way to log in yet). hr.team_members gains a partial
// unique index on user_id -- "link an existing user to an employee safely"
// enforced at the DB level: one login identity maps to at most one
// employee record, never silently shared.
//
// Also seeds/backfills the bootstrap admin account
// (00000000-0000-0000-0000-000000000001, the same fixed id every prior
// session already manually seeded via ad-hoc `psql` -- see
// PROGRESS_LOG.md v4) with a real password and the Owner role, so a fresh
// OR an already-running cirrus_db both end up with at least one working
// login. Written defensively (ON CONFLICT DO NOTHING / backfill-only
// UPDATE) since the real cirrus_db already has this exact row from that
// earlier manual seeding.
import { MigrationInterface, QueryRunner } from 'typeorm';

const BOOTSTRAP_ADMIN_ID = '00000000-0000-0000-0000-000000000001';
// bcrypt hash of 'ChangeMe123!' (cost 10) -- meant to be changed
// immediately via PATCH /user-access/users/:id.
const BOOTSTRAP_ADMIN_PASSWORD_HASH = '$2b$10$0PN9kWKdGR0hiKEr9HKeleG8f1WXlZjCq/qdLXbCbzWXAYa9Pr7Xm';

export class UserAuthentication1788494000000 implements MigrationInterface {
  name = 'UserAuthentication1788494000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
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

  public async down(queryRunner: QueryRunner): Promise<void> {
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
