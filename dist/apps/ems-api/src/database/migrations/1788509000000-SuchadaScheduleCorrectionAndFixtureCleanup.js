"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SuchadaScheduleCorrectionAndFixtureCleanup1788509000000 = void 0;
class SuchadaScheduleCorrectionAndFixtureCleanup1788509000000 {
    constructor() {
        this.name = 'SuchadaScheduleCorrectionAndFixtureCleanup1788509000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      INSERT INTO hr.working_schedules (employee_id, working_days_per_week, hours_per_day, start_time, end_time, effective_date, notes, created_by)
      SELECT '5f735d7b-261b-4242-be96-982cc67cb168', 5, 4.00, '09:00:00', '13:00:00', '2026-09-17',
        'Correction: the 2026-09-16 standardize-end-time-to-17:00 bulk update wrongly widened her clock window to 09:00-17:00 while leaving hours_per_day at 4.00. Restored her real 4h span (09:00-13:00, matching her pre-bulk-update row) via a new row per this append-only table. See PROGRESS_LOG.md v106/v107.',
        '00000000-0000-0000-0000-000000000001'
      WHERE NOT EXISTS (
        SELECT 1 FROM hr.working_schedules
        WHERE employee_id = '5f735d7b-261b-4242-be96-982cc67cb168' AND effective_date = '2026-09-17'
      );

      DELETE FROM operations.technician_reports WHERE id IN ('cc936f5e-5fdc-4ce9-8dd2-7db041ad089a', '0006795d-e2e4-4ec3-b4d7-e2936b2f343e');
      DELETE FROM hr.work_sessions WHERE id IN ('651ddf64-0c07-4e99-873e-734b34116836', '0bfeddc8-cb5c-407e-8be4-fe0d6e79e182');
      DELETE FROM hr.attendance_records WHERE id IN ('63703f31-9b4b-44b0-b7bf-e98274d2e013', 'cdf5a328-46f2-418a-9a82-33fa694d0f78', '1c564628-4aa5-4378-a903-c4b43f54a14b');
    `);
    }
    // Fix 2's deletes are deliberately NOT reversed here -- they purge known
    // test-fixture rows on purpose; reinserting them would defeat the point
    // of this migration and there's no real data to lose (confirmed live in
    // v106: no real employee, no computed payroll figure touches any of
    // them). Only Fix 1's own inserted row is removed, restoring the exact
    // pre-migration state for what this migration can actually reverse.
    async down(queryRunner) {
        await queryRunner.query(`
      DELETE FROM hr.working_schedules
      WHERE employee_id = '5f735d7b-261b-4242-be96-982cc67cb168' AND effective_date = '2026-09-17';
    `);
    }
}
exports.SuchadaScheduleCorrectionAndFixtureCleanup1788509000000 = SuchadaScheduleCorrectionAndFixtureCleanup1788509000000;
