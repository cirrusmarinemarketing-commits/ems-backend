// claude_prompt.txt ("Database Enhancement -- Persist Overtime in
// hr.device_scans"): Phase 1 investigation findings (full detail in
// PROGRESS_LOG.md's own entry for this task), summarized here since they
// directly justify every design choice below:
//
// - `late_minutes`/`early_leave_minutes`/`window_code`/`counted`/`flag` on
//   hr.device_scans are ALL computed in application code today
//   (device-scan-rules.ts's pure functions, called from
//   device-scans.service.ts / app-attendance.service.ts) -- there is NO
//   existing database trigger on hr.device_scans at all (confirmed:
//   searched every CREATE TRIGGER in the live schema dump; none targets
//   this table). This migration is therefore the FIRST database-level
//   calculation for this table, not an extension of an existing one.
// - The one directly analogous existing convention is `core.set_updated_at()`
//   -- a BEFORE UPDATE trigger that sets `NEW.updated_at` directly, the
//   same "derive a column on the row being written, inside a BEFORE
//   trigger" idiom this migration's own trigger function follows for
//   `over_time`.
// - hr.attendance_windows.reference_time is a plain `time without time
//   zone`, unique per `code` (`idx_attendance_windows_code`). The seeded
//   'leave' row's reference_time is configurable via PATCH
//   /attendance-windows (never hardcoded in application code) -- this
//   migration reads it live from the table on every calculation, exactly
//   like device-scan-rules.ts's own computeEarlyLeaveMinutes does via its
//   caller-supplied `WindowDef.referenceMinutes`. 17:00 is never assumed.
// - Timezone convention: device-scan-rules.ts's own `bangkokMinutesOfDay()`
//   reads a scan's Bangkok wall-clock time-of-day via a fixed +7-hour
//   shift off the UTC instant (Thailand has no DST, so this is exact, not
//   an approximation) -- `calc_leave_overtime_minutes()` below replicates
//   that exact arithmetic in SQL (`(scanned_at AT TIME ZONE 'UTC') +
//   interval '7 hours'`), not Postgres's named `'Asia/Bangkok'` zone
//   (numerically identical for this offset, but this keeps every line
//   traceable 1:1 back to the TypeScript it mirrors). NOTE: this is
//   deliberately NOT the same convention `hr.clock_attendance_sync_daily_record()`
//   uses elsewhere in this schema (`NEW."timestamp" AT TIME ZONE 'UTC'`
//   with no +7h shift, i.e. a UTC calendar date) -- that trigger belongs
//   to the separate "Employee Attendance" system (hr.clock_attendance/
//   hr.attendance_records), not hr.device_scans, and this migration
//   intentionally follows hr.device_scans' OWN established convention,
//   not that unrelated one.
// - `late_minutes`/`early_leave_minutes` are plain `integer`, no CHECK
//   constraint, no DEFAULT -- `over_time` matches exactly (integer,
//   nullable, no default, no CHECK), per the task's own "confirm against
//   existing conventions" instruction.
// - No existing mechanism anywhere in this schema automatically cascades
//   a recalculation when a referenced CONFIG table changes (there is no
//   trigger on hr.attendance_windows beyond its own `set_updated_at`).
//   The established pattern for "recompute derived data on demand" in
//   this codebase is a standalone, manually-invoked SQL function (e.g.
//   `operations.recompute_work_order_status`, `procurement.recompute_po_subtotal`,
//   and this same module's own `DeviceScansService.recalculateWorkDateRange`
//   at the application layer). This migration adds exactly that kind of
//   function, `hr.recompute_device_scans_leave_overtime()`, rather than
//   inventing a new automatic cross-table cascade trigger this schema has
//   no precedent for anywhere.
// - `over_time` is computed per scan ROW from `window_code`/`scanned_at`
//   alone (plus the live `attendance_windows` lookup) -- deliberately
//   independent of `counted`. The task frames the rule in terms of "the
//   actual leave scan timestamp," a per-event property, and `counted` is
//   itself set by a separate application-layer process
//   (`recomputeGroupCounted`) that can run before OR after this trigger
//   fires; making `over_time` depend on `counted` would require this
//   migration to also react to that separate process's own writes, which
//   the task does not ask for and which would be a second, unrequested
//   expansion of scope.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class DeviceScansLeaveOvertime1788528000000 implements MigrationInterface {
  name = 'DeviceScansLeaveOvertime1788528000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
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

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_device_scans_leave_overtime_update ON hr.device_scans;`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_device_scans_leave_overtime_insert ON hr.device_scans;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS hr.device_scans_set_leave_overtime();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS hr.recompute_device_scans_leave_overtime();`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS hr.calc_leave_overtime_minutes(text, timestamptz);`);
    await queryRunner.query(`ALTER TABLE hr.device_scans DROP COLUMN over_time;`);
  }
}
