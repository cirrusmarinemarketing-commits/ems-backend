// [Session-scoped job parts, Part 1] "A work session is 'what a
// technician borrowed/used during that specific stretch of work.'" Closes
// the gap operations.job_parts had no relationship to hr.work_sessions at
// all (confirmed live against schema_dump_9.sql and the live DB's own
// information_schema.columns in v78's session) -- the report page's Job
// Parts section had to fall back to technician_report_id, which doesn't
// exist yet at the time parts are actually requested mid-session, forcing
// a "save the report first" placeholder.
//
// Nullable, ON DELETE SET NULL -- same pattern this schema already uses
// for warehouse_id (1788501000000-JobPartWarehouseIntegration): not every
// job part is created during an active session (planning-ahead parts
// created before a technician even checks in legitimately have none), and
// a work session being deleted must never block or corrupt historical Job
// Part data. NOT backfilled: every existing row predates this column, its
// real originating session (if any) is genuinely unknown, and is never
// guessed -- stays NULL, per this repo's established "handle historical
// rows safely, do not silently rewrite them" convention (confirmed live:
// all 17 existing job_parts rows have no session to infer, see
// PROGRESS_LOG.md).
//
// Additive only: technician_report_id is untouched (still nullable, still
// populated by whatever already sets it) -- this column exists alongside
// it, not instead of it.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class JobPartWorkSession1788502000000 implements MigrationInterface {
  name = 'JobPartWorkSession1788502000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.job_parts
        ADD COLUMN work_session_id uuid REFERENCES hr.work_sessions(id) ON DELETE SET NULL;
      CREATE INDEX idx_job_parts_work_session_id ON operations.job_parts (work_session_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS operations.idx_job_parts_work_session_id;
      ALTER TABLE operations.job_parts DROP COLUMN IF EXISTS work_session_id;
    `);
  }
}
