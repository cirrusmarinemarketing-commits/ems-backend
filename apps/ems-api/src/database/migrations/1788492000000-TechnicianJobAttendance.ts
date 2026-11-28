// Migration (DATABASE_V3.md §35): Technician Job Attendance.
//
// hr.work_sessions (pre-existing -- the real Project/Work Order/Scheduled
// Job/Task check-in/check-out ledger, DATABASE_V3.md §31) is reused, not
// duplicated, as the Job Check-in/Check-out log the brief asks for. It gains
// the same photo+GPS evidence shape already established on
// hr.clock_attendance (check_in_selfie_storage_key/latitude/longitude/
// accuracy, mirrored for check_out_*), plus started_at -- a separate,
// nullable "the technician actually began the job" timestamp, distinct from
// check_in_at ("arrived at the work location"), settable immediately (at
// check-in) or later (a dedicated action).
//
// operations.technician_reports gains an optional work_session_id FK, so a
// report can (but need not) trace back to the specific job session it
// documents -- the brief's "then complete the Technician Report" step
// following Job Check-out.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class TechnicianJobAttendance1788492000000 implements MigrationInterface {
  name = 'TechnicianJobAttendance1788492000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE hr.work_sessions
        ADD COLUMN started_at timestamptz,
        ADD COLUMN check_in_selfie_storage_key text,
        ADD COLUMN check_in_latitude numeric(9,6),
        ADD COLUMN check_in_longitude numeric(9,6),
        ADD COLUMN check_in_accuracy numeric(8,2),
        ADD COLUMN check_out_selfie_storage_key text,
        ADD COLUMN check_out_latitude numeric(9,6),
        ADD COLUMN check_out_longitude numeric(9,6),
        ADD COLUMN check_out_accuracy numeric(8,2),
        ADD CONSTRAINT chk_work_sessions_started_after_checkin CHECK (started_at IS NULL OR started_at >= check_in_at),
        ADD CONSTRAINT chk_work_sessions_started_before_checkout CHECK (started_at IS NULL OR check_out_at IS NULL OR started_at <= check_out_at);

      ALTER TABLE operations.technician_reports
        ADD COLUMN work_session_id uuid REFERENCES hr.work_sessions(id) ON DELETE SET NULL;
      CREATE INDEX idx_technician_reports_work_session_id ON operations.technician_reports (work_session_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS operations.idx_technician_reports_work_session_id;
      ALTER TABLE operations.technician_reports
        DROP COLUMN IF EXISTS work_session_id;

      ALTER TABLE hr.work_sessions
        DROP CONSTRAINT IF EXISTS chk_work_sessions_started_before_checkout,
        DROP CONSTRAINT IF EXISTS chk_work_sessions_started_after_checkin,
        DROP COLUMN IF EXISTS check_out_accuracy,
        DROP COLUMN IF EXISTS check_out_longitude,
        DROP COLUMN IF EXISTS check_out_latitude,
        DROP COLUMN IF EXISTS check_out_selfie_storage_key,
        DROP COLUMN IF EXISTS check_in_accuracy,
        DROP COLUMN IF EXISTS check_in_longitude,
        DROP COLUMN IF EXISTS check_in_latitude,
        DROP COLUMN IF EXISTS check_in_selfie_storage_key,
        DROP COLUMN IF EXISTS started_at;
    `);
  }
}
