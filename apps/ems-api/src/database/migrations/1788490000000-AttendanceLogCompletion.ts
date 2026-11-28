// Migration (DATABASE_V3.md §33): completes the Attendance architecture.
// hr.clock_attendance (pre-existing, never wired to any write endpoint)
// becomes the immutable check-in/check-out event log: adds employee_id (the
// hr.team_members identity -- it only had core.users' user_id before),
// working_schedule_id, and calculated late/early/OT columns, and is made
// append-only (drops the mutable updated_at/its trigger, adds a reject
// trigger). hr.working_schedules gains start_time/end_time -- needed to
// tell "late" apart from "on time" at all. hr.attendance_records itself is
// UNCHANGED here (it becomes a derived daily summary going forward, but
// that's an ems-backend service-layer behavior change, not a schema one --
// its shape already supports being upserted this way).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AttendanceLogCompletion1788490000000 implements MigrationInterface {
  name = 'AttendanceLogCompletion1788490000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE hr.working_schedules
        ADD COLUMN start_time time,
        ADD COLUMN end_time time;

      DROP TRIGGER IF EXISTS trg_clock_attendance_set_updated_at ON hr.clock_attendance;
      ALTER TABLE hr.clock_attendance
        DROP COLUMN updated_at,
        ADD COLUMN employee_id uuid NOT NULL REFERENCES hr.team_members(id),
        ADD COLUMN working_schedule_id uuid REFERENCES hr.working_schedules(id) ON DELETE SET NULL,
        ADD COLUMN late_minutes numeric(6,2),
        ADD COLUMN early_departure_minutes numeric(6,2),
        ADD COLUMN overtime_minutes numeric(6,2);
      CREATE INDEX idx_clock_attendance_employee_timestamp ON hr.clock_attendance (employee_id, "timestamp");

      CREATE OR REPLACE FUNCTION hr.reject_clock_attendance_mutation()
      RETURNS trigger AS $BODY$
      BEGIN
        RAISE EXCEPTION 'hr.clock_attendance is an immutable append-only log; individual check-in/check-out events are never edited or deleted';
      END; $BODY$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_clock_attendance_append_only
        BEFORE UPDATE OR DELETE ON hr.clock_attendance
        FOR EACH ROW EXECUTE FUNCTION hr.reject_clock_attendance_mutation();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_clock_attendance_append_only ON hr.clock_attendance;
      DROP FUNCTION IF EXISTS hr.reject_clock_attendance_mutation();
      DROP INDEX IF EXISTS hr.idx_clock_attendance_employee_timestamp;
      ALTER TABLE hr.clock_attendance
        DROP COLUMN IF EXISTS overtime_minutes,
        DROP COLUMN IF EXISTS early_departure_minutes,
        DROP COLUMN IF EXISTS late_minutes,
        DROP COLUMN IF EXISTS working_schedule_id,
        DROP COLUMN IF EXISTS employee_id,
        ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
      CREATE TRIGGER trg_clock_attendance_set_updated_at BEFORE UPDATE ON hr.clock_attendance
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      ALTER TABLE hr.working_schedules
        DROP COLUMN IF EXISTS start_time,
        DROP COLUMN IF EXISTS end_time;
    `);
  }
}
