"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TechnicianJobAttendance1788492000000 = void 0;
class TechnicianJobAttendance1788492000000 {
    constructor() {
        this.name = 'TechnicianJobAttendance1788492000000';
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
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
exports.TechnicianJobAttendance1788492000000 = TechnicianJobAttendance1788492000000;
