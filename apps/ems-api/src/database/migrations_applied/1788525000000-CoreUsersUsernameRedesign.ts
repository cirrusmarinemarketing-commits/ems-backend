// "Adapt ems-backend to the new core.users schema" (claude_prompt.txt /
// PROGRESS_LOG.md v45). Mirrors a change already hand-applied to live
// cirrus_db via a SQL file named `alter_core_users_redesign.sql` -- that
// file does not exist anywhere in this repository (confirmed by an
// exhaustive filesystem search; see the v45 report's "could not do as
// written" section), so this migration's shape is derived from the task's
// own verbal column list (and independently confirmed against a read-only
// catalog check of live cirrus_db, which has exactly the 19 post-redesign
// columns the task describes). Written idempotently throughout --
// information_schema/pg_catalog checks before every DDL statement -- since
// cirrus_db already has this change; running it there must be a no-op, not
// an error. `down` is not reversible: the old columns' data is simply gone
// on any database this migration actually changes anything on; restore
// from backup.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CoreUsersUsernameRedesign1788525000000 implements MigrationInterface {
  name = 'CoreUsersUsernameRedesign1788525000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. hr.team_members (the Stage 5 read-only view) is retired -- every
    // row of core.users is now a person, so there is no separate "team
    // member" subset to present a view over.
    await queryRunner.query(`DROP VIEW IF EXISTS hr.team_members;`);

    // 2. avatar_url -> profile. A plain rename (no data change) -- only
    // runs if avatar_url still exists and profile doesn't yet, so it's
    // idempotent against a database where this already happened.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='core' AND table_name='users' AND column_name='avatar_url')
           AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='core' AND table_name='users' AND column_name='profile')
        THEN
          ALTER TABLE core.users RENAME COLUMN avatar_url TO profile;
        END IF;
      END $$;
    `);

    // 3. Add `username` (text, NOT NULL, unique case-insensitively).
    // Nullable first so a backfill can run before the NOT NULL is applied
    // -- a fresh throwaway database built from schema_dump_31.sql (pre-
    // redesign) has existing rows with no username at all, and this
    // migration must give every one of them a real, unique value rather
    // than fail the NOT NULL constraint. The backfill value is derived
    // from email (or, failing that, the row's own id) -- deterministic,
    // never colliding (the id suffix guarantees uniqueness even if two
    // rows' derived email-prefixes would otherwise collide), and never
    // run again once a username is already set (idempotent).
    await queryRunner.query(`
      ALTER TABLE core.users ADD COLUMN IF NOT EXISTS username text;
    `);
    await queryRunner.query(`
      UPDATE core.users
      SET username = lower(regexp_replace(COALESCE(email, 'user'), '[^a-zA-Z0-9]+', '_', 'g')) || '_' || substr(id::text, 1, 8)
      WHERE username IS NULL;
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema='core' AND table_name='users' AND column_name='username' AND is_nullable='YES'
        ) THEN
          ALTER TABLE core.users ALTER COLUMN username SET NOT NULL;
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON core.users (lower(username));
    `);

    // 4. Drop the columns this redesign retires. is_employee/can_login
    // (the merge-saga distinction this whole task dissolves),
    // is_technician/access_scope (both become computed/removed per
    // decisions 3-4, never stored again), status (superseded by the
    // existing is_active boolean), job_title/notes (dropped outright, no
    // replacement column).
    await queryRunner.query(`
      ALTER TABLE core.users
        DROP COLUMN IF EXISTS can_login,
        DROP COLUMN IF EXISTS is_employee,
        DROP COLUMN IF EXISTS status,
        DROP COLUMN IF EXISTS is_technician,
        DROP COLUMN IF EXISTS access_scope,
        DROP COLUMN IF EXISTS job_title,
        DROP COLUMN IF EXISTS notes;
    `);

    // 5. The two enum types those dropped columns used. Only droppable
    // once no column references them -- the ALTER TABLE above already
    // ran, so this is safe in the same transaction.
    await queryRunner.query(`DROP TYPE IF EXISTS core.active_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS core.user_access_scope;`);
  }

  public async down(): Promise<void> {
    throw new Error(
      'CoreUsersUsernameRedesign is not reversible by a migration -- can_login/is_employee/status/' +
        'is_technician/access_scope/job_title/notes/hr.team_members are dropped outright and their data ' +
        'cannot be reconstructed. Restore the database from a backup taken before this migration ran.',
    );
  }
}
