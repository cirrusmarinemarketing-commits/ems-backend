// Stage 4 of merging hr.team_members into core.users (per claude_prompt.txt
// / PROGRESS_LOG.md v17-v21). Moves the employee columns into core.users
// and backfills them. hr.team_members itself is left completely alone --
// still a real table, still holding its own rows -- it simply becomes
// unused by ems-backend as of this stage's code change (see
// team-members.service.ts and friends); Stage 5 is what eventually retires
// it. The data is not real.
//
// Live-DB facts gathered before writing this file (full detail in
// PROGRESS_LOG.md v22):
//   - 21 hr.team_members rows exist today.
//   - 0 linked rows have a team_members.email differing (case-insensitive)
//     from core.users.email.
//   - 5 linked rows have a different `name` on each side (team_members.name
//     is the real name; core.users.name was set to the login email at
//     account-creation time for those -- exactly the v17-flagged bug this
//     backfill corrects by copying team_members.name over).
//   - 1 row (the bootstrap admin, 00000000-0000-0000-0000-000000000001) has
//     team_members.status disagreeing with core.users.is_active -- a
//     pre-existing data inconsistency this migration does not resolve
//     (is_active is explicitly not touched here; status is copied to its
//     own new column, not used to override is_active).
//   - Code search (item 1a) for enumName/schema/cast references to
//     hr.employment_type, hr.active_status or hr.team_member_access_scope
//     in ems-backend found none: TeamMember.employmentType/status/
//     accessScope are all mapped as plain `varchar` (the entity's own
//     comment: "mapped as varchar here since synchronize is disabled and
//     the database enforces the real constraint"), so no TypeORM enum
//     binding needed updating for the schema move.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class CoreUsersMergeStage4EmployeeColumns1788517000000 implements MigrationInterface {
  name = 'CoreUsersMergeStage4EmployeeColumns1788517000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // (a) Move the three enum types to schema core. hr.team_members'
    // existing employment_type/status/access_scope columns follow
    // automatically -- Postgres tracks a column's type by oid, not by
    // schema-qualified name, so this is a pure rename with no data or
    // constraint effect on hr.team_members itself.
    await queryRunner.query(`
      ALTER TYPE hr.employment_type SET SCHEMA core;
      ALTER TYPE hr.active_status SET SCHEMA core;
      ALTER TYPE hr.team_member_access_scope SET SCHEMA core;
    `);

    // (b) Add the employee columns to core.users. Types/lengths copied
    // from hr.team_members' real catalog definition; every one of them
    // (job_title, department, address, city, country, start_date, notes,
    // employment_type, status, access_scope) is NOT NULL on hr.team_members
    // but made NULLABLE here -- a core.users row that isn't an employee has
    // no value for any of them. Only is_employee and is_technician keep a
    // NOT NULL DEFAULT, per the task's explicit instruction; the rest get
    // no default (left NULL until a backfill/create fills them in,
    // deliberately -- a default would make every brand-new login-only row
    // look like it has real employee data).
    await queryRunner.query(`
      ALTER TABLE core.users
        ADD COLUMN is_employee boolean NOT NULL DEFAULT false,
        ADD COLUMN job_title text,
        ADD COLUMN department text,
        ADD COLUMN address text,
        ADD COLUMN city text,
        ADD COLUMN country text,
        ADD COLUMN start_date date,
        ADD COLUMN notes text,
        ADD COLUMN employment_type core.employment_type,
        ADD COLUMN status core.active_status,
        ADD COLUMN is_technician boolean NOT NULL DEFAULT false,
        ADD COLUMN access_scope core.team_member_access_scope;
    `);

    // (c) Backfill from hr.team_members by id (core.users.id =
    // hr.team_members.id holds for every row since Stage 3). name/phone
    // are always set to team_members' own value -- when they already
    // match this is a no-op; when they differ, the employee's real name/
    // phone wins over whatever core.users held (e.g. a login's name
    // copied from its own email at account-creation time). avatar_url is
    // only filled from team_members.avatar when it was NULL -- an existing
    // avatar_url is never overwritten. email/is_active/external_subject/
    // password_hash are untouched, exactly as instructed.
    await queryRunner.query(`
      UPDATE core.users u SET
        is_employee = true,
        job_title = tm.role,
        department = tm.department,
        address = tm.address,
        city = tm.city,
        country = tm.country,
        start_date = tm.start_date,
        notes = tm.notes,
        employment_type = tm.employment_type,
        status = tm.status,
        is_technician = tm.is_technician,
        access_scope = tm.access_scope,
        name = tm.name,
        phone = tm.phone,
        avatar_url = COALESCE(u.avatar_url, tm.avatar)
      FROM hr.team_members tm
      WHERE u.id = tm.id;
    `);

    // (d) Checks -- abort (via the migration runner's own transaction
    // wrapping) if either fails.
    await queryRunner.query(`
      DO $$
      DECLARE
        employee_count int;
        team_member_count int;
        missing_count int;
      BEGIN
        SELECT count(*) INTO employee_count FROM core.users WHERE is_employee = true;
        SELECT count(*) INTO team_member_count FROM hr.team_members;
        IF employee_count != team_member_count THEN
          RAISE EXCEPTION 'Stage 4 check failed: % core.users rows have is_employee = true but hr.team_members has % rows -- backfill did not cover every row.', employee_count, team_member_count;
        END IF;

        SELECT count(*) INTO missing_count
        FROM hr.team_members tm
        WHERE NOT EXISTS (SELECT 1 FROM core.users u WHERE u.id = tm.id);
        IF missing_count > 0 THEN
          RAISE EXCEPTION 'Stage 4 check failed: % hr.team_members row(s) have no matching core.users row -- Stage 2/3''s own invariant is violated.', missing_count;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Does NOT restore any core.users.name/phone value this migration's
    // own up() overwrote with hr.team_members' value -- the old value is
    // simply gone, not saved anywhere. Only the additive schema changes
    // (the enum schema move and the 11 new columns) are reversed.
    await queryRunner.query(`
      ALTER TABLE core.users
        DROP COLUMN is_employee,
        DROP COLUMN job_title,
        DROP COLUMN department,
        DROP COLUMN address,
        DROP COLUMN city,
        DROP COLUMN country,
        DROP COLUMN start_date,
        DROP COLUMN notes,
        DROP COLUMN employment_type,
        DROP COLUMN status,
        DROP COLUMN is_technician,
        DROP COLUMN access_scope;

      ALTER TYPE core.employment_type SET SCHEMA hr;
      ALTER TYPE core.active_status SET SCHEMA hr;
      ALTER TYPE core.team_member_access_scope SET SCHEMA hr;
    `);
  }
}
