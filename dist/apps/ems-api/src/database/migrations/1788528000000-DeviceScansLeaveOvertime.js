"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeviceScansLeaveOvertime1788528000000 = void 0;
class DeviceScansLeaveOvertime1788528000000 {
    constructor() {
        this.name = 'DeviceScansLeaveOvertime1788528000000';
    }
    async up(queryRunner) {
        // 2.1 -- nullable, no default; existing rows get NULL automatically,
        // so no existing row is invalidated.
        await queryRunner.query(`
      ALTER TABLE hr.device_scans ADD COLUMN over_time integer;
    `);
        // A pure (non-trigger) calculation function -- shared by the trigger
        // below AND the backfill/manual-recompute function further down, so
        // the rule is implemented exactly once, not duplicated between "new
        // row" and "recompute existing rows" paths.
        await queryRunner.query(`
      CREATE FUNCTION hr.calc_leave_overtime_minutes(p_window_code text, p_scanned_at timestamptz)
      RETURNS integer
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_reference_time time;
        v_bangkok_ts timestamp;
        v_minutes_of_day integer;
        v_reference_minutes integer;
      BEGIN
        -- claude_prompt.txt §2.2 "Do not calculate overtime for other window codes."
        IF p_window_code IS DISTINCT FROM 'leave' THEN
          RETURN NULL;
        END IF;

        -- claude_prompt.txt §Phase1.5 "How reference_time is selected for
        -- the leave window": the single hr.attendance_windows row whose
        -- code = 'leave' (idx_attendance_windows_code is UNIQUE on code,
        -- so at most one row can match). Read live, every call -- never
        -- cached, never hardcoded.
        SELECT reference_time INTO v_reference_time
        FROM hr.attendance_windows
        WHERE code = 'leave';

        -- No 'leave' window configured, or it has no reference_time set:
        -- mirrors device-scan-rules.ts's own "referenceMinutes === null ->
        -- return null" defensive pattern for computeEarlyLeaveMinutes --
        -- never guess a time, never raise an error for a config gap.
        IF v_reference_time IS NULL THEN
          RETURN NULL;
        END IF;

        -- Bangkok wall-clock time-of-day, truncated to the minute --
        -- the exact arithmetic device-scan-rules.ts's bangkokMinutesOfDay()
        -- uses (fixed +7h shift off the UTC instant; see this file's own
        -- header comment for why this, not a named timezone, was chosen).
        v_bangkok_ts := (p_scanned_at AT TIME ZONE 'UTC') + interval '7 hours';
        v_minutes_of_day := EXTRACT(HOUR FROM v_bangkok_ts)::integer * 60
          + EXTRACT(MINUTE FROM v_bangkok_ts)::integer;
        v_reference_minutes := EXTRACT(HOUR FROM v_reference_time)::integer * 60
          + EXTRACT(MINUTE FROM v_reference_time)::integer;

        -- claude_prompt.txt §2.2 rules: later -> positive minutes; equal
        -- or earlier -> NULL (early departure stays early_leave_minutes'
        -- own, untouched responsibility).
        IF v_minutes_of_day > v_reference_minutes THEN
          RETURN v_minutes_of_day - v_reference_minutes;
        ELSE
          RETURN NULL;
        END IF;
      END;
      $$;
    `);
        // claude_prompt.txt §2.3: the trigger function itself -- same "BEFORE
        // trigger sets NEW.<derived column> directly" idiom as
        // core.set_updated_at(), applied to this table for the first time.
        await queryRunner.query(`
      CREATE FUNCTION hr.device_scans_set_leave_overtime() RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        NEW.over_time := hr.calc_leave_overtime_minutes(NEW.window_code, NEW.scanned_at);
        RETURN NEW;
      END;
      $$;
    `);
        // claude_prompt.txt §2.3 "New leave scan insertion": unconditional on
        // INSERT -- there is no OLD row to compare against yet.
        await queryRunner.query(`
      CREATE TRIGGER trg_device_scans_leave_overtime_insert
        BEFORE INSERT ON hr.device_scans
        FOR EACH ROW
        EXECUTE FUNCTION hr.device_scans_set_leave_overtime();
    `);
        // claude_prompt.txt §2.3 "Updates to relevant leave scan fields": the
        // WHEN clause scopes recalculation to UPDATEs that actually change
        // `window_code` or `scanned_at` -- an unrelated UPDATE (e.g. the
        // application layer's own `counted`/`flag`/`late_minutes` recompute,
        // which never touches these two columns) never re-fires this trigger,
        // so `over_time` is never clobbered or redundantly recomputed by a
        // write that has nothing to do with it.
        await queryRunner.query(`
      CREATE TRIGGER trg_device_scans_leave_overtime_update
        BEFORE UPDATE ON hr.device_scans
        FOR EACH ROW
        WHEN (NEW.window_code IS DISTINCT FROM OLD.window_code OR NEW.scanned_at IS DISTINCT FROM OLD.scanned_at)
        EXECUTE FUNCTION hr.device_scans_set_leave_overtime();
    `);
        // claude_prompt.txt §2.3 "Changes to the configured leave reference
        // time, if the existing database architecture requires recalculation":
        // it does not -- see this file's own header comment -- so this is a
        // standalone, manually-invoked recompute function (the established
        // convention for "recompute derived data on demand" in this codebase),
        // not an automatic trigger on hr.attendance_windows. Also used by
        // §2.4's backfill, immediately below.
        await queryRunner.query(`
      CREATE FUNCTION hr.recompute_device_scans_leave_overtime() RETURNS integer
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_count integer;
      BEGIN
        UPDATE hr.device_scans
        SET over_time = hr.calc_leave_overtime_minutes(window_code, scanned_at)
        WHERE window_code = 'leave';

        GET DIAGNOSTICS v_count = ROW_COUNT;
        RETURN v_count;
      END;
      $$;
    `);
        // claude_prompt.txt §2.4 "Existing Data Backfill" -- reuses the exact
        // same calculation function the trigger uses (hr.calc_leave_overtime_minutes),
        // scoped to window_code = 'leave' only; every other row is left
        // untouched (its over_time stays NULL, the column's own default for
        // every pre-existing row from the ADD COLUMN above).
        await queryRunner.query(`SELECT hr.recompute_device_scans_leave_overtime();`);
    }
    async down(queryRunner) {
        await queryRunner.query(`DROP TRIGGER IF EXISTS trg_device_scans_leave_overtime_update ON hr.device_scans;`);
        await queryRunner.query(`DROP TRIGGER IF EXISTS trg_device_scans_leave_overtime_insert ON hr.device_scans;`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS hr.device_scans_set_leave_overtime();`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS hr.recompute_device_scans_leave_overtime();`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS hr.calc_leave_overtime_minutes(text, timestamptz);`);
        await queryRunner.query(`ALTER TABLE hr.device_scans DROP COLUMN over_time;`);
    }
}
exports.DeviceScansLeaveOvertime1788528000000 = DeviceScansLeaveOvertime1788528000000;
