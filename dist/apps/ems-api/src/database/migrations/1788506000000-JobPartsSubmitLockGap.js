"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobPartsSubmitLockGap1788506000000 = void 0;
// [Close submit-lock gap] `v93`'s audit found `v90`'s "a submitted report
// locks everything, no action buttons remain anywhere" claim was only ever
// true on TechnicianReportDetailPage.tsx's own embedded JobPartsSection
// (readOnly={report.status !== 'draft'}) -- reproduced live there: with a
// real submitted report's Work Order still open (not completed),
// POST /job-parts (create) for that same work_session_id still succeeded,
// because job-parts.controller.ts's whole authorization model has zero
// concept of operations.technician_reports.status anywhere, and
// JobPartsPage.tsx's own primary /job-parts entry point mounts
// JobPartsSection with no readOnly prop at all (always write-enabled).
//
// This closes it at the real source, matching this project's established
// "put the invariant in the DB, don't trust every application code path to
// remember to check" pattern (exactly the RecomputeWorkOrderStatus/
// enforce_job_part_insert_status precedent): a technician_reports row
// existing for a work_session_id with status <> 'draft' means every
// job_parts row tied to that SAME work_session_id is frozen -- no new
// INSERT, no UPDATE (create/request/issue/use/return/cancel/edit all go
// through one or the other) can reference it once locked. A job_parts row
// with NO work_session_id at all (the pre-session-scoping "planning ahead"
// path, or one attached only via technician_report_id/work_order_id) is
// never touched by this -- there is no session-scoped report to lock
// against.
//
// Deliberately scoped to INSERT/UPDATE only, matching the task's own
// literal instruction -- DELETE (remove()) is untouched: it already only
// ever succeeds on a planned/requested/cancelled row (operations.
// protect_job_part_delete, pre-existing), a narrower case this task wasn't
// asked to extend, flagged in PROGRESS_LOG.md as a stated judgment call
// rather than silently included.
class JobPartsSubmitLockGap1788506000000 {
    constructor() {
        this.name = 'JobPartsSubmitLockGap1788506000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      CREATE OR REPLACE FUNCTION operations.guard_job_part_session_report_lock() RETURNS trigger
          LANGUAGE plpgsql
          AS $$
      BEGIN
        IF NEW.work_session_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM operations.technician_reports tr
          WHERE tr.work_session_id = NEW.work_session_id AND tr.status <> 'draft'
        ) THEN
          RAISE EXCEPTION 'Job Parts for this Work Session are locked -- its Technician Report has already been submitted';
        END IF;
        RETURN NEW;
      END; $$;

      ALTER FUNCTION operations.guard_job_part_session_report_lock() OWNER TO postgres;

      CREATE TRIGGER trg_job_parts_guard_session_report_lock
        BEFORE INSERT OR UPDATE ON operations.job_parts
        FOR EACH ROW
        EXECUTE FUNCTION operations.guard_job_part_session_report_lock();
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_job_parts_guard_session_report_lock ON operations.job_parts;
      DROP FUNCTION IF EXISTS operations.guard_job_part_session_report_lock();
    `);
    }
}
exports.JobPartsSubmitLockGap1788506000000 = JobPartsSubmitLockGap1788506000000;
