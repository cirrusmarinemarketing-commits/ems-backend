// Stage 1 of merging hr.team_members into core.users (per claude_prompt.txt
// / PROGRESS_LOG.md v17's audit). Additive only -- adds the columns the
// later stages will need, changes nothing else, and the application must
// behave exactly as before this runs.
//
// Decision already taken for the later stages: a person who has both a
// `users` row and a `team_members` row keeps the `users.id`; a person with
// no login keeps `team_members.id` as the id of a new `users` row. This
// migration does not touch `hr.team_members`, any foreign key, or any
// enum -- it only prepares `core.users` to eventually hold people who
// cannot log in.
//
// can_login: a person merged in with no login (no external_subject/
// password) still needs a `core.users` row to exist at all -- `is_active`
// already means "can act in the system," which is a different question
// from "has credentials to log in." Defaults to true so every existing row
// (all of which can log in today) is unaffected.
//
// external_subject NOT NULL dropped: a future no-login row has no subject
// to carry. idx_users_external_subject (a plain unique index, not
// recreated here per the task) already allows multiple NULLs in Postgres,
// so no index change is needed to keep "every real subject is unique."
//
// employee_code: the company's employee number. Does not exist anywhere
// today (checked: not in this schema, not in any migration, not in any
// repo's code -- see PROGRESS_LOG.md v17). bigint, not int/text, to match
// hr.device_scans.device_user_code / hr.device_user_map.device_user_code
// exactly -- those are the only existing numeric employee identifiers, and
// the fingerprint reader drops leading zeros, so comparisons must stay
// numeric on both sides. Nullable + partial unique (not every person has
// one yet).
//
// lower(email) unique index: core.users had no email-uniqueness guarantee
// at all before this (hr.team_members already has one, see
// 1788488000000-TeamMemberEmailUnique.ts). Checked by hand against the
// live cirrus_db with a SELECT ... GROUP BY lower(email) HAVING count(*) >
// 1 before writing this file: zero case-insensitive duplicates found, so
// the index is safe to add now. (If that check ever needs re-running
// before this migration runs again, e.g. against a different database,
// the same query is what to use -- see PROGRESS_LOG.md v18.)
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CoreUsersMergeStage1Columns1788514000000 implements MigrationInterface {
  name = 'CoreUsersMergeStage1Columns1788514000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE core.users ADD COLUMN can_login boolean NOT NULL DEFAULT true;

      ALTER TABLE core.users ALTER COLUMN external_subject DROP NOT NULL;

      ALTER TABLE core.users ADD COLUMN employee_code bigint;
      CREATE UNIQUE INDEX idx_users_employee_code ON core.users (employee_code) WHERE employee_code IS NOT NULL;

      CREATE UNIQUE INDEX idx_users_email_lower ON core.users (lower(email)) WHERE email IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restoring external_subject NOT NULL will fail if any row was given a
    // NULL subject by a later stage in the meantime (expected once Stage 2
    // starts inserting no-login people) -- that failure is correct, not a
    // bug in this migration: it means data now depends on the nullability
    // this stage introduced, so reverting Stage 1 alone is no longer safe
    // and Stage 2's own down() must run first.
    await queryRunner.query(`
      DROP INDEX IF EXISTS core.idx_users_email_lower;
      DROP INDEX IF EXISTS core.idx_users_employee_code;
      ALTER TABLE core.users DROP COLUMN IF EXISTS employee_code;
      ALTER TABLE core.users ALTER COLUMN external_subject SET NOT NULL;
      ALTER TABLE core.users DROP COLUMN IF EXISTS can_login;
    `);
  }
}
