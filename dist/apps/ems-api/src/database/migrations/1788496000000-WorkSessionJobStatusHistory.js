"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkSessionJobStatusHistory1788496000000 = void 0;
// [v17 -- Multi-session Job Workflow] hr.work_sessions previously had no
// record of "which job status did the technician select AT THIS
// CHECKOUT" -- only operations.work_orders.status (a single mutable
// current-state column) was updated, and each later checkout on the same
// Work Order silently overwrote it. With one Work Order now able to have
// many completed sessions, the brief's own example ("Session 1: In
// Progress, Session 2: On Hold, Session 3: Completed") is impossible to
// reconstruct from the Work Order's current status alone once a second
// checkout has happened. job_status_at_checkout is a per-session,
// point-in-time historical record -- distinct from, and never a
// replacement for, the Work Order's own present-tense status column.
//
// Also adds a partial UNIQUE index enforcing "one completed Work Session
// -> at most one Technician Report" at the database level (task
// requirement: "if a DB constraint is appropriate and safe, use one" --
// confirmed zero existing duplicates before adding this).
class WorkSessionJobStatusHistory1788496000000 {
    constructor() {
        this.name = 'WorkSessionJobStatusHistory1788496000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE hr.work_sessions ADD COLUMN job_status_at_checkout text;

      CREATE UNIQUE INDEX idx_technician_reports_work_session_id_unique
        ON operations.technician_reports (work_session_id)
        WHERE work_session_id IS NOT NULL;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DROP INDEX IF EXISTS operations.idx_technician_reports_work_session_id_unique;
      ALTER TABLE hr.work_sessions DROP COLUMN IF EXISTS job_status_at_checkout;
    `);
    }
}
exports.WorkSessionJobStatusHistory1788496000000 = WorkSessionJobStatusHistory1788496000000;
