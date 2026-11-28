"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutoAssignOnAdHocCheckIn1788505000000 = void 0;
// [Auto-create assignment on ad-hoc check-in] `v90`/`v91` found the same bug
// twice in two different controllers (job-parts.controller.ts,
// work-orders.controller.ts): code that only recognizes a formal
// hr.work_assignments row, missing the deliberate "Check In to Other Work"
// ad-hoc path (MyWorkPage.tsx), which intentionally creates NO assignment
// row. Rather than teaching every controller to also check hr.work_sessions
// (which `v91` did once, as a narrow fix, for job-parts.controller.ts only),
// this closes the gap at the source: WorkSessionService.checkIn() now
// creates a real hr.work_assignments row itself whenever a Work Order
// check-in happens for a technician who doesn't already have one -- see the
// application-side change in work-sessions.service.ts. From here on there is
// only ever one source of truth for "is this technician on this Work Order,"
// so every existing/future controller that already trusts
// hr.work_assignments (work-orders.controller.ts, work-sessions.controller.ts
// itself, job-parts.controller.ts) is correct with ZERO further code changes.
//
// This migration does the two purely-DB-side pieces:
//
//  1. A partial unique index on (team_member_id, work_order_id) WHERE
//     work_order_id IS NOT NULL. Confirmed via a live query first that zero
//     duplicate pairs exist today, so this is safe to add outright. Scoped
//     to work_order_id specifically (not project_id/scheduled_job_id/task_id
//     -- those targets have no equivalent "assignment-gated visibility"
//     concept anywhere in this codebase, confirmed by grep: no controller
//     scopes Project/Scheduled-Job/Task visibility off hr.work_assignments
//     the way work-orders.controller.ts does for Work Orders -- so nothing
//     elsewhere depends on those targets staying duplicate-free, and this
//     migration doesn't touch them). This is also what makes the
//     application-side INSERT ... ON CONFLICT DO NOTHING in
//     WorkSessionService actually race-safe, not just a check-then-insert.
//  2. A one-time backfill: for every existing hr.work_sessions row
//     targeting a Work Order where the technician has no matching
//     hr.work_assignments row, create one now, marked the same way Part 1's
//     application code marks its own auto-created rows (`notes = 'Auto-
//     created from ad-hoc check-in'`) -- closes the gap for historical
//     ad-hoc check-ins too, so work-orders.controller.ts's existing
//     assignment-only check (untouched by this task) correctly recognizes
//     them without needing any code change there at all.
class AutoAssignOnAdHocCheckIn1788505000000 {
    constructor() {
        this.name = 'AutoAssignOnAdHocCheckIn1788505000000';
    }
    async up(queryRunner) {
        // Backfill BEFORE the index: an INSERT ... SELECT DISTINCT can't itself
        // produce a within-batch duplicate (each (team_member_id, work_order_id)
        // pair appears at most once thanks to DISTINCT), and doing it first means
        // this step needs no ON CONFLICT clause of its own -- the index below is
        // purely for the application code's future inserts.
        await queryRunner.query(`
      INSERT INTO hr.work_assignments (team_member_id, work_order_id, is_primary, notes, assigned_at)
      SELECT DISTINCT ws.team_member_id, ws.work_order_id, false, 'Auto-created from ad-hoc check-in', now()
      FROM hr.work_sessions ws
      WHERE ws.work_order_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM hr.work_assignments wa
          WHERE wa.team_member_id = ws.team_member_id AND wa.work_order_id = ws.work_order_id
        );
    `);
        await queryRunner.query(`
      CREATE UNIQUE INDEX uq_work_assignments_team_member_work_order
        ON hr.work_assignments (team_member_id, work_order_id)
        WHERE work_order_id IS NOT NULL;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`DROP INDEX IF EXISTS hr.uq_work_assignments_team_member_work_order;`);
        // Backfilled rows are deliberately NOT removed on down() -- they're
        // real, correct assignment rows at this point (indistinguishable in
        // effect from ones created any other way) and other data may already
        // reference/depend on them; reverting the index is what makes this
        // migration's schema change reversible, not un-doing the data fix.
    }
}
exports.AutoAssignOnAdHocCheckIn1788505000000 = AutoAssignOnAdHocCheckIn1788505000000;
