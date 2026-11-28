"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NormalizePersonNameCopies1788521000000 = void 0;
class NormalizePersonNameCopies1788521000000 {
    constructor() {
        this.name = 'NormalizePersonNameCopies1788521000000';
    }
    async up(queryRunner) {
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
    async down() {
        throw new Error('NormalizePersonNameCopies is not reversible by a migration -- the dropped text columns are gone, ' +
            'and whichever of them this migration actually dropped cannot be reconstructed from core.users alone ' +
            '(a current name is not the name that was stored at the time). Restore the database from a backup taken before this migration ran.');
    }
}
exports.NormalizePersonNameCopies1788521000000 = NormalizePersonNameCopies1788521000000;
