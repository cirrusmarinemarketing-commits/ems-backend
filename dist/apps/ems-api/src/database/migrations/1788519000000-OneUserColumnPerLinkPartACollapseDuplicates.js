"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OneUserColumnPerLinkPartACollapseDuplicates1788519000000 = void 0;
class OneUserColumnPerLinkPartACollapseDuplicates1788519000000 {
    constructor() {
        this.name = 'OneUserColumnPerLinkPartACollapseDuplicates1788519000000';
    }
    async up(queryRunner) {
        // 1. Abort the whole migration if any row has both sides of a pair
        // set and disagreeing -- reports the offending ids.
        await queryRunner.query(`
      DO $$
      DECLARE
        v_count int;
        v_ids text;
      BEGIN
        SELECT count(*), string_agg(id::text, ', ')
          INTO v_count, v_ids
          FROM hr.clock_attendance
          WHERE user_id IS NOT NULL AND employee_id IS NOT NULL AND user_id <> employee_id;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part A abort: % row(s) in hr.clock_attendance have user_id <> employee_id (both non-NULL): %', v_count, v_ids;
        END IF;

        SELECT count(*), string_agg(id::text, ', ')
          INTO v_count, v_ids
          FROM inventory.stock_ledger
          WHERE performed_by IS NOT NULL AND performed_by_team_member_id IS NOT NULL AND performed_by <> performed_by_team_member_id;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part A abort: % row(s) in inventory.stock_ledger have performed_by <> performed_by_team_member_id (both non-NULL): %', v_count, v_ids;
        END IF;

        SELECT count(*), string_agg(id::text, ', ')
          INTO v_count, v_ids
          FROM operations.job_parts
          WHERE issued_by IS NOT NULL AND issued_by_team_member_id IS NOT NULL AND issued_by <> issued_by_team_member_id;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part A abort: % row(s) in operations.job_parts have issued_by <> issued_by_team_member_id (both non-NULL): %', v_count, v_ids;
        END IF;
      END $$;
    `);
        // 2. Backfill the surviving column from the dropped one wherever the
        // surviving one is NULL. USER triggers disabled per-table, for this
        // one statement only, then re-enabled -- see header comment.
        await queryRunner.query(`
      ALTER TABLE hr.clock_attendance DISABLE TRIGGER USER;
      UPDATE hr.clock_attendance SET user_id = employee_id WHERE user_id IS NULL AND employee_id IS NOT NULL;
      ALTER TABLE hr.clock_attendance ENABLE TRIGGER USER;

      ALTER TABLE inventory.stock_ledger DISABLE TRIGGER USER;
      UPDATE inventory.stock_ledger SET performed_by = performed_by_team_member_id WHERE performed_by IS NULL AND performed_by_team_member_id IS NOT NULL;
      ALTER TABLE inventory.stock_ledger ENABLE TRIGGER USER;

      ALTER TABLE operations.job_parts DISABLE TRIGGER USER;
      UPDATE operations.job_parts SET issued_by = issued_by_team_member_id WHERE issued_by IS NULL AND issued_by_team_member_id IS NOT NULL;
      ALTER TABLE operations.job_parts ENABLE TRIGGER USER;
    `);
        // 3. Recreate, on the surviving column, whatever index/ON DELETE rule
        // the dropped column had and the surviving one lacked. Nothing to do
        // for hr.clock_attendance.user_id (see header comment).
        await queryRunner.query(`
      CREATE INDEX idx_stock_movements_performed_by ON inventory.stock_ledger (performed_by);
      ALTER TABLE inventory.stock_ledger DROP CONSTRAINT stock_movements_performed_by_fkey;
      ALTER TABLE inventory.stock_ledger
        ADD CONSTRAINT stock_movements_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES core.users(id) ON DELETE SET NULL;

      CREATE INDEX idx_job_parts_issued_by ON operations.job_parts (issued_by);
      ALTER TABLE operations.job_parts DROP CONSTRAINT job_parts_issued_by_fkey;
      ALTER TABLE operations.job_parts
        ADD CONSTRAINT job_parts_issued_by_fkey FOREIGN KEY (issued_by) REFERENCES core.users(id) ON DELETE SET NULL;
    `);
        // 4. Rewrite the two trigger functions that reference a column being
        // dropped below -- same behaviour otherwise.
        await queryRunner.query(`
      CREATE OR REPLACE FUNCTION hr.clock_attendance_sync_daily_record()
       RETURNS trigger
       LANGUAGE plpgsql
      AS $function$
      DECLARE
        v_date date := (NEW."timestamp" AT TIME ZONE 'UTC')::date;
      BEGIN
        INSERT INTO hr.attendance_records (
          employee_id, employee_name, date, status, check_in_at, check_out_at, created_by
        ) VALUES (
          NEW.user_id, NEW.employee_name, v_date,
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
        await queryRunner.query(`
      CREATE OR REPLACE FUNCTION operations.job_parts_stock_movement()
       RETURNS trigger
       LANGUAGE plpgsql
      AS $function$
      DECLARE
        issued_delta   numeric(12,3) := NEW.quantity_issued - OLD.quantity_issued;
        returned_delta numeric(12,3) := NEW.quantity_returned - OLD.quantity_returned;
      BEGIN
        IF NEW.item_id IS NULL THEN
          RETURN NEW;
        END IF;

        IF issued_delta > 0 THEN
          INSERT INTO inventory.stock_ledger
            (
              item_id,
              warehouse_id,
              movement_type,
              quantity,
              unit_cost_at_movement,
              reference_type,
              reference_id,
              performed_by,
              work_order_id
            )
          VALUES
            (
              NEW.item_id,
              NEW.warehouse_id,
              'issue',
              -issued_delta,
              NEW.unit_cost,
              'job_part',
              NEW.id,
              NEW.issued_by,
              NEW.work_order_id
            );
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_ledger
            (
              item_id,
              warehouse_id,
              movement_type,
              quantity,
              unit_cost_at_movement,
              reference_type,
              reference_id,
              performed_by,
              work_order_id
            )
          VALUES
            (
              NEW.item_id,
              NEW.warehouse_id,
              'return',
              returned_delta,
              NEW.unit_cost,
              'job_part',
              NEW.id,
              NEW.issued_by,
              NEW.work_order_id
            );
        END IF;

        RETURN NEW;
      END;
      $function$;
    `);
        // 5. Drop the three duplicate columns -- their own indexes/FKs/NOT
        // NULL constraints (idx_clock_attendance_employee_timestamp,
        // clock_attendance_employee_id_fkey, clock_attendance_employee_id_not_null,
        // idx_stock_movements_performed_by_team_member_id,
        // stock_movements_performed_by_team_member_id_fkey,
        // idx_job_parts_issued_by_team_member_id,
        // job_parts_issued_by_team_member_id_fkey) go with them automatically.
        await queryRunner.query(`
      ALTER TABLE hr.clock_attendance DROP COLUMN employee_id;
      ALTER TABLE inventory.stock_ledger DROP COLUMN performed_by_team_member_id;
      ALTER TABLE operations.job_parts DROP COLUMN issued_by_team_member_id;
    `);
        // 6. Post-checks.
        await queryRunner.query(`
      DO $$
      DECLARE
        v_count int;
      BEGIN
        SELECT count(*) INTO v_count FROM information_schema.columns
          WHERE table_schema = 'hr' AND table_name = 'clock_attendance' AND column_name = 'employee_id';
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part A post-check failed: hr.clock_attendance.employee_id still exists';
        END IF;

        SELECT count(*) INTO v_count FROM information_schema.columns
          WHERE table_schema = 'inventory' AND table_name = 'stock_ledger' AND column_name = 'performed_by_team_member_id';
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part A post-check failed: inventory.stock_ledger.performed_by_team_member_id still exists';
        END IF;

        SELECT count(*) INTO v_count FROM information_schema.columns
          WHERE table_schema = 'operations' AND table_name = 'job_parts' AND column_name = 'issued_by_team_member_id';
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part A post-check failed: operations.job_parts.issued_by_team_member_id still exists';
        END IF;

        SELECT count(*) INTO v_count FROM hr.clock_attendance WHERE user_id IS NULL;
        IF v_count > 0 THEN
          RAISE EXCEPTION 'Part A post-check failed: % hr.clock_attendance row(s) have NULL user_id after backfill', v_count;
        END IF;
      END $$;
    `);
    }
    async down() {
        throw new Error('Part A (OneUserColumnPerLinkPartACollapseDuplicates) is not reversible by a migration -- ' +
            'employee_id/performed_by_team_member_id/issued_by_team_member_id are dropped and their values ' +
            'are gone wherever they differed from (or filled in a NULL on) the surviving column. ' +
            'Restore the database from a backup taken before this migration ran.');
    }
}
exports.OneUserColumnPerLinkPartACollapseDuplicates1788519000000 = OneUserColumnPerLinkPartACollapseDuplicates1788519000000;
