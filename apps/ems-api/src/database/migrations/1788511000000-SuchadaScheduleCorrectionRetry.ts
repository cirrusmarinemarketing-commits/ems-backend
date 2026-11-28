// Migration (v109): fixes a real bug in the previous attempt at this same
// correction (migration 1788509000000-SuchadaScheduleCorrectionAndFixtureCleanup,
// which DID execute successfully this task but inserted ZERO rows, caught
// by this task's own live re-verification after running it -- not left
// unnoticed).
//
// Root cause: every prior session (v106/v107/v108) read
// hr.working_schedules.effective_date through node-pg's default `date`
// type parser, which builds a JS Date at LOCAL midnight and is then
// displayed via `JSON.stringify`/`toISOString()`, always UTC -- on this
// Thailand-timezone (UTC+7) host that silently shifts a real stored date
// back by one calendar day in every log/printout (`2026-09-17` on disk
// prints as `"2026-09-16T17:00:00.000Z"`). Confirmed live this task via
// `effective_date::text` (a plain date has no timezone to convert -- that
// cast is unambiguous): Suchada Meesuk's real bad row (`b3499ad1…`,
// `09:00-17:00`, `hours_per_day 4.00`, the "standardize end time to 17:00"
// bulk-update mistake) is actually stored at `effective_date 2026-09-17`,
// not `2026-09-16` as every prior entry believed. 1788509000000's own
// `WHERE NOT EXISTS (… effective_date = '2026-09-17')` guard therefore
// matched that SAME pre-existing bad row and correctly inserted nothing --
// not a classifier block, not a schema problem, a real date-off-by-one in
// this app's own prior analysis.
//
// The fix: insert the real correction at `2026-09-18` -- genuinely later
// than the bad row's real stored date (no tie, no ambiguous findAsOf()
// ordering), and still `<=` both of her real attendance days
// (`2026-09-25`, `2026-09-30`, confirmed live via `date::text` this same
// pass) so the standard-schedule display is corrected for both.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class SuchadaScheduleCorrectionRetry1788511000000 implements MigrationInterface {
  name = 'SuchadaScheduleCorrectionRetry1788511000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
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

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM hr.working_schedules
      WHERE employee_id = '5f735d7b-261b-4242-be96-982cc67cb168' AND effective_date = '2026-09-18';
    `);
  }
}
