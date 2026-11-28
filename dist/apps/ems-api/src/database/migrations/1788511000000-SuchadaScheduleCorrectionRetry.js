"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SuchadaScheduleCorrectionRetry1788511000000 = void 0;
class SuchadaScheduleCorrectionRetry1788511000000 {
    constructor() {
        this.name = 'SuchadaScheduleCorrectionRetry1788511000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      INSERT INTO hr.working_schedules (employee_id, working_days_per_week, hours_per_day, start_time, end_time, effective_date, notes, created_by)
      SELECT '5f735d7b-261b-4242-be96-982cc67cb168', 5, 4.00, '09:00:00', '13:00:00', '2026-09-18',
        'Retry of migration 1788509000000''s correction, which executed but inserted 0 rows -- its own effective_date (2026-09-17) collided with the bad row''s real stored date (also 2026-09-17, previously misread as 2026-09-16 due to a UTC-display timezone artifact, confirmed live via effective_date::text). This row uses 2026-09-18 instead, unambiguously later than the bad row. See PROGRESS_LOG.md v109.',
        '00000000-0000-0000-0000-000000000001'
      WHERE NOT EXISTS (
        SELECT 1 FROM hr.working_schedules
        WHERE employee_id = '5f735d7b-261b-4242-be96-982cc67cb168' AND effective_date = '2026-09-18'
      );
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DELETE FROM hr.working_schedules
      WHERE employee_id = '5f735d7b-261b-4242-be96-982cc67cb168' AND effective_date = '2026-09-18';
    `);
    }
}
exports.SuchadaScheduleCorrectionRetry1788511000000 = SuchadaScheduleCorrectionRetry1788511000000;
