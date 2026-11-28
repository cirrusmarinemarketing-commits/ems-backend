"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RecomputeWorkOrderStatus1788504000000 = void 0;
// [Aggregate Work Order status, entry-point rules round] Confirmed bug:
// WorkSessionService.checkOut() used to write dto.jobStatus straight onto
// operations.work_orders.status -- so one assigned technician's own
// checkout could flip the whole Work Order to 'completed' even while
// other assigned technicians were still actively working it, and a later
// checkout would silently clobber whatever an earlier one had just set.
//
// hr.work_sessions.job_status_at_checkout (WorkSessionJobStatusHistory,
// 1788496000000) already records each technician's OWN signal, per
// session, without being overwritten by anyone else -- that column is
// untouched by this migration. What's missing is the AGGREGATE: the Work
// Order should only actually become 'completed' once EVERY technician
// currently assigned to it (hr.work_assignments, confirmed the real
// "who's on this job" relationship -- chk_work_assignments_one_target
// ties each row to exactly one of project/work_order/scheduled_job/task)
// has no remaining open work on it.
//
// operations.recompute_work_order_status(work_order_id) mirrors the
// existing operations.recompute_work_order_actual_cost /
// recompute_requisition_status pattern exactly: a plpgsql function that
// derives one column from related rows, invoked via an AFTER trigger
// rather than called from application code. "Everyone assigned is done"
// is defined as: for every hr.work_assignments row targeting this Work
// Order, that technician's OWN latest hr.work_sessions row on this same
// Work Order (by check_in_at, the same ordering WorkOrderDetailPage.tsx's
// latestCompletedSessionId already relies on) is checked out AND its
// job_status_at_checkout is 'completed'. A technician assigned but never
// checked in has no such session at all, which correctly counts as "not
// done" (no session satisfies the EXISTS check below) rather than being
// silently skipped. A Work Order with zero hr.work_assignments rows is
// left untouched (RETURN before the UPDATE) -- there is no one to have
// finished, so "everyone assigned is done" would otherwise be vacuously
// (and wrongly) true the instant any ad-hoc, unassigned check-in/out
// happened against it.
//
// Deliberately narrow: this only ever WRITES 'completed'. It never moves
// a Work Order back out of 'completed', and it never derives 'in_progress'
// / 'on_hold' / 'cancelled' from checkout activity -- the task's own
// confirmed bug report was specifically about the 'completed' overwrite,
// and a completed Work Order already rejects new check-ins
// (WorkSessionService.checkIn's existing guard), so there is no live path
// that could re-open one for this trigger to have to reconcile against.
class RecomputeWorkOrderStatus1788504000000 {
    constructor() {
        this.name = 'RecomputeWorkOrderStatus1788504000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      CREATE OR REPLACE FUNCTION operations.recompute_work_order_status(p_work_order_id uuid) RETURNS void
          LANGUAGE plpgsql
          AS $$
      DECLARE
        v_incomplete_count int;
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM hr.work_assignments WHERE work_order_id = p_work_order_id) THEN
          RETURN;
        END IF;

        SELECT COUNT(*) INTO v_incomplete_count
        FROM hr.work_assignments wa
        WHERE wa.work_order_id = p_work_order_id
          AND NOT EXISTS (
            SELECT 1
            FROM hr.work_sessions ws
            WHERE ws.team_member_id = wa.team_member_id
              AND ws.work_order_id = p_work_order_id
              AND ws.check_out_at IS NOT NULL
              AND ws.job_status_at_checkout = 'completed'
              AND ws.check_in_at = (
                SELECT MAX(ws2.check_in_at)
                FROM hr.work_sessions ws2
                WHERE ws2.team_member_id = wa.team_member_id
                  AND ws2.work_order_id = p_work_order_id
              )
          );

        IF v_incomplete_count = 0 THEN
          UPDATE operations.work_orders
          SET status = 'completed'
          WHERE id = p_work_order_id AND status <> 'completed';
        END IF;
      END; $$;

      ALTER FUNCTION operations.recompute_work_order_status(uuid) OWNER TO postgres;

      CREATE OR REPLACE FUNCTION operations.trg_work_sessions_recompute_wo_status() RETURNS trigger
          LANGUAGE plpgsql
          AS $$
      BEGIN
        IF NEW.work_order_id IS NOT NULL AND NEW.check_out_at IS NOT NULL AND OLD.check_out_at IS NULL THEN
          PERFORM operations.recompute_work_order_status(NEW.work_order_id);
        END IF;
        RETURN NEW;
      END; $$;

      ALTER FUNCTION operations.trg_work_sessions_recompute_wo_status() OWNER TO postgres;

      CREATE TRIGGER trg_work_sessions_recompute_wo_status
        AFTER UPDATE ON hr.work_sessions
        FOR EACH ROW
        EXECUTE FUNCTION operations.trg_work_sessions_recompute_wo_status();
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_work_sessions_recompute_wo_status ON hr.work_sessions;
      DROP FUNCTION IF EXISTS operations.trg_work_sessions_recompute_wo_status();
      DROP FUNCTION IF EXISTS operations.recompute_work_order_status(uuid);
    `);
    }
}
exports.RecomputeWorkOrderStatus1788504000000 = RecomputeWorkOrderStatus1788504000000;
