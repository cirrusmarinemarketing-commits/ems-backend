// "Normalize: remove the person names that are copied as text into other
// tables" (claude_prompt.txt / PROGRESS_LOG.md v31) -- drops the ten
// text-copy-of-a-person's-name columns the catalog confirmed exist, each
// paired with the FK that already identifies the same person; every read
// that used to return the stored text now returns core.users.name through
// that FK instead (app-side JOIN, not a DB view -- see v31's code-change
// list). inventory_sys was not read or touched, per the task.
//
// Live-DB facts gathered before writing this file (full detail in
// PROGRESS_LOG.md v31):
//   - All ten tables are empty live (hr.*, operations.technician_reports,
//     assets.tool_checkouts all have 0 rows today -- the user ran
//     database/scripts/wipe_users_except_admin.sql against cirrus_db
//     between v29 and this task). Every one of the per-column abort checks
//     below is therefore a no-op on today's data; written generically (not
//     "if rows > 0") since this migration must stay correct whenever it
//     actually runs against live data that isn't empty.
//   - Find 3 (schema-wide search: functions, views, RLS policies, indexes,
//     generated columns) found exactly one object that actually needs
//     rewriting: hr.clock_attendance_sync_daily_record() (the AFTER INSERT
//     trigger function on hr.clock_attendance that Part A, v30, already
//     rewrote once) -- its INSERT into hr.attendance_records still names
//     employee_name on both sides (NEW.employee_name, and the target
//     column), both dropped here. Rewritten below a second time to drop
//     employee_name from both.
//   - hr.guard_payroll_finalization() (BEFORE UPDATE on hr.payroll_records)
//     was found by the same search but needs NO rewrite: it diffs
//     to_jsonb(OLD)/to_jsonb(NEW) generically (minus a fixed exclusion
//     list that never named employee_name), so dropping the column changes
//     what to_jsonb returns automatically, with no textual reference to
//     update. Verified unchanged-but-still-correct in the throwaway DB
//     test below.
//   - hr.leave_requests_apply_balance() matched the search by a code
//     COMMENT ("employee_name-only, free-text entries") but contains no
//     actual column reference to leave_requests.employee_name anywhere in
//     its body -- a false positive, confirmed by reading the full function
//     definition; left untouched.
//   - No view, RLS policy (0 exist in this database), index, or generated
//     column references any of the ten columns.
//   - Nothing in quotations/backend, cirrusweb, or scripts references any
//     of the ten columns (repo-wide case-insensitive search, both the
//     snake_case DB name and the camelCase API name for each) -- nothing
//     to list under "other repos still using the old names."
//   - hr.training_participants.name (member_id) has zero TypeORM entity,
//     service, or controller anywhere in ems-backend -- the only reference
//     in the whole repo is the Stage 3 merge migration that repointed its
//     member_id FK. Dropped here at the DB level like the other nine;
//     there is no application code to change for it.
//   - No PDF or export generator (payroll slips, technician report PDFs,
//     attendance exports) exists anywhere in this codebase -- searched,
//     found none. This task item is a no-op: there is nothing to update.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class NormalizePersonNameCopies1788521000000 implements MigrationInterface {
  name = 'NormalizePersonNameCopies1788521000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Per-column abort-and-exclude check (task's own Change §1): a
    // column is left OUT of this migration (not dropped) if any of its
    // rows has a NULL FK and a non-empty name -- that name is the only
    // copy and can't be recovered from core.users. Every other column
    // still gets dropped in the same transaction. Decision recorded in a
    // temp table so the DDL below (which can't be made conditional inline
    // without dynamic SQL) can read it back.
    await queryRunner.query(`
      CREATE TEMP TABLE person_name_migration_decisions (
        column_key text PRIMARY KEY,
        drop_it boolean NOT NULL
      ) ON COMMIT DROP;
    `);

    await queryRunner.query(`
      DO $$
      DECLARE
        v_count int;
        v_ids   text;
      BEGIN
        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.attendance_records WHERE employee_id IS NULL AND employee_name IS NOT NULL AND employee_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.attendance_records.employee_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.attendance_records.employee_name in place: % row(s) have NULL employee_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.clock_attendance WHERE user_id IS NULL AND employee_name IS NOT NULL AND employee_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.clock_attendance.employee_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.clock_attendance.employee_name in place: % row(s) have NULL user_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.leave_requests WHERE employee_id IS NULL AND employee_name IS NOT NULL AND employee_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.leave_requests.employee_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.leave_requests.employee_name in place: % row(s) have NULL employee_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.payroll_records WHERE employee_id IS NULL AND employee_name IS NOT NULL AND employee_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.payroll_records.employee_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.payroll_records.employee_name in place: % row(s) have NULL employee_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM operations.technician_reports WHERE technician_id IS NULL AND technician_name IS NOT NULL AND technician_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('operations.technician_reports.technician_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving operations.technician_reports.technician_name in place: % row(s) have NULL technician_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.expense_claims WHERE submitter_id IS NULL AND submitter_name IS NOT NULL AND submitter_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.expense_claims.submitter_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.expense_claims.submitter_name in place: % row(s) have NULL submitter_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.certifications WHERE member_id IS NULL AND member_name IS NOT NULL AND member_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.certifications.member_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.certifications.member_name in place: % row(s) have NULL member_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.training_records WHERE trainer_id IS NULL AND trainer_name IS NOT NULL AND trainer_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.training_records.trainer_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.training_records.trainer_name in place: % row(s) have NULL trainer_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM hr.training_participants WHERE member_id IS NULL AND name IS NOT NULL AND name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('hr.training_participants.name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving hr.training_participants.name in place: % row(s) have NULL member_id with a non-empty name: %', v_count, v_ids; END IF;

        SELECT count(*), string_agg(id::text, ', ') INTO v_count, v_ids
          FROM assets.tool_checkouts WHERE borrower_id IS NULL AND borrower_name IS NOT NULL AND borrower_name <> '';
        INSERT INTO person_name_migration_decisions VALUES ('assets.tool_checkouts.borrower_name', v_count = 0);
        IF v_count > 0 THEN RAISE NOTICE 'Leaving assets.tool_checkouts.borrower_name in place: % row(s) have NULL borrower_id with a non-empty name: %', v_count, v_ids; END IF;
      END $$;
    `);

    // 2. Rewrite the one real dependent found in Find 3 -- same behaviour
    // otherwise, minus the two employee_name references (hr.clock_
    // attendance.employee_name read, hr.attendance_records.employee_name
    // written). Assumes both sides are actually dropped below, which
    // today's data (both checks above pass with 0 rows) means they are;
    // if either were ever left out by step 1 on different data, this
    // function would need a follow-up fix to match. hr.guard_payroll_
    // finalization() needs no rewrite (diffs to_jsonb(OLD)/to_jsonb(NEW)
    // generically, with no textual reference to employee_name) and is
    // left completely untouched.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION hr.clock_attendance_sync_daily_record()
       RETURNS trigger
       LANGUAGE plpgsql
      AS $function$
      DECLARE
        v_date date := (NEW."timestamp" AT TIME ZONE 'UTC')::date;
      BEGIN
        INSERT INTO hr.attendance_records (
          employee_id, date, status, check_in_at, check_out_at, created_by
        ) VALUES (
          NEW.user_id, v_date,
          (CASE WHEN NEW.clock_type = 'clock_in' THEN 'present' ELSE 'absent' END)::hr.attendance_status,
          CASE WHEN NEW.clock_type = 'clock_in' THEN NEW."timestamp" ELSE NULL END,
          CASE WHEN NEW.clock_type = 'clock_out' THEN NEW."timestamp" ELSE NULL END,
          NEW.created_by
        )
        ON CONFLICT (employee_id, date) DO UPDATE SET
          check_in_at  = CASE WHEN NEW.clock_type = 'clock_in'
                               THEN LEAST(COALESCE(hr.attendance_records.check_in_at, NEW."timestamp"), NEW."timestamp")
                               ELSE hr.attendance_records.check_in_at END,
          check_out_at = CASE WHEN NEW.clock_type = 'clock_out'
                               THEN GREATEST(COALESCE(hr.attendance_records.check_out_at, NEW."timestamp"), NEW."timestamp")
                               ELSE hr.attendance_records.check_out_at END,
          updated_at = now();

        RETURN NEW;
      END; $function$;
    `);

    // 3. Drop every column whose decision came back true; leave the rest
    // (if any) in place, with a NOTICE already raised for each above.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.attendance_records.employee_name') THEN
          EXECUTE 'ALTER TABLE hr.attendance_records DROP COLUMN employee_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.clock_attendance.employee_name') THEN
          EXECUTE 'ALTER TABLE hr.clock_attendance DROP COLUMN employee_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.leave_requests.employee_name') THEN
          EXECUTE 'ALTER TABLE hr.leave_requests DROP COLUMN employee_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.payroll_records.employee_name') THEN
          EXECUTE 'ALTER TABLE hr.payroll_records DROP COLUMN employee_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'operations.technician_reports.technician_name') THEN
          EXECUTE 'ALTER TABLE operations.technician_reports DROP COLUMN technician_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.expense_claims.submitter_name') THEN
          EXECUTE 'ALTER TABLE hr.expense_claims DROP COLUMN submitter_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.certifications.member_name') THEN
          EXECUTE 'ALTER TABLE hr.certifications DROP COLUMN member_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.training_records.trainer_name') THEN
          EXECUTE 'ALTER TABLE hr.training_records DROP COLUMN trainer_name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'hr.training_participants.name') THEN
          EXECUTE 'ALTER TABLE hr.training_participants DROP COLUMN name';
        END IF;
        IF (SELECT drop_it FROM person_name_migration_decisions WHERE column_key = 'assets.tool_checkouts.borrower_name') THEN
          EXECUTE 'ALTER TABLE assets.tool_checkouts DROP COLUMN borrower_name';
        END IF;
      END $$;
    `);

    // 4. Post-check: every column this migration decided to drop must
    // actually be gone; every column it decided to leave in place (if any)
    // must still be there.
    await queryRunner.query(`
      DO $$
      DECLARE
        rec record;
        v_exists boolean;
        v_schema text;
        v_table text;
        v_column text;
      BEGIN
        FOR rec IN SELECT column_key, drop_it FROM person_name_migration_decisions LOOP
          v_schema := split_part(rec.column_key, '.', 1);
          v_table := split_part(rec.column_key, '.', 2);
          v_column := split_part(rec.column_key, '.', 3);
          SELECT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = v_schema AND table_name = v_table AND column_name = v_column
          ) INTO v_exists;
          IF rec.drop_it AND v_exists THEN
            RAISE EXCEPTION 'Post-check failed: % was supposed to be dropped but still exists', rec.column_key;
          END IF;
          IF NOT rec.drop_it AND NOT v_exists THEN
            RAISE EXCEPTION 'Post-check failed: % was supposed to be left in place but is gone', rec.column_key;
          END IF;
        END LOOP;
      END $$;
    `);
  }

  public async down(): Promise<void> {
    throw new Error(
      'NormalizePersonNameCopies is not reversible by a migration -- the dropped text columns are gone, ' +
        'and whichever of them this migration actually dropped cannot be reconstructed from core.users alone ' +
        '(a current name is not the name that was stored at the time). Restore the database from a backup taken before this migration ran.',
    );
  }
}
