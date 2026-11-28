// [Restore access_scope, make it editable, and add profile photo upload,
// claude_prompt.txt] `core.users.access_scope` was dropped by the "Adapt
// ems-backend to the new core.users schema" task (v45) -- "by mistake," per
// this task's own Problem statement; its behavior was important and must
// come back. Already restored by hand on cirrus_db via
// restore_access_scope.sql (that file itself doesn't exist in this repo --
// confirmed, not assumed; the resulting shape was verified instead against
// the live catalog: a nullable `core.user_access_scope` enum
// (field_only/office_only/hybrid), NULL meaning unrestricted). This
// migration is the file-only equivalent of that hand SQL, written
// idempotently (decision 4) because the database already has these
// changes -- confirmed safe to re-run by actually re-running it against an
// already-redesigned throwaway database (see this round's own report).
// Deliberately does NOT include the one-time Admin backfill
// ("without the Admin update") -- that part is the user's own hand
// operation, not something a migration should redo.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class RestoreAccessScope1788526000000 implements MigrationInterface {
  name = 'RestoreAccessScope1788526000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE core.user_access_scope AS ENUM ('field_only', 'office_only', 'hybrid');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      ALTER TABLE core.users
        ADD COLUMN IF NOT EXISTS access_scope core.user_access_scope;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE core.users DROP COLUMN IF EXISTS access_scope;
      DROP TYPE IF EXISTS core.user_access_scope;
    `);
  }
}
