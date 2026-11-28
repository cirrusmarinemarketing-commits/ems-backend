"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobPartUsageAttribution1788498000000 = void 0;
// [Job Parts / Work-Order-Centric Usage, v31] "If multiple technicians are
// assigned to the same Work Order, they should all see the same Job Parts
// list... they should record actual usage, not create separate duplicated
// part issue reports." operations.job_parts already correctly supports a
// SHARED, Work-Order-scoped row per part (quantity_issued/used/returned are
// already delta-accumulated, so multiple technicians calling the same
// "use" action against the SAME row already correctly sums into one
// quantity_used -- confirmed live, §46/v25). What was genuinely missing was
// PER-TECHNICIAN ATTRIBUTION of that shared total ("Technician A -- 2,
// B -- 3, C -- 1") -- a single quantity_used column can hold the total but
// not who contributed how much of it.
//
// Smallest appropriate extension (not a duplicated stock-issue record):
// one new, append-only ledger table, one row per technician's own
// contribution to an existing shared job_parts line's quantity_used. A
// bridge trigger (mirroring the existing job_parts_stock_movement pattern)
// rolls each inserted row into its parent job_parts.quantity_used/status/
// used_at automatically -- so the parent row's own total_cost/customer_price
// (GENERATED from quantity_used) and every existing constraint
// (chk_job_parts_used_returned_within_issued, the status state machine)
// keep working completely unchanged, still DB-enforced, never bypassed.
class JobPartUsageAttribution1788498000000 {
    constructor() {
        this.name = 'JobPartUsageAttribution1788498000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      CREATE TABLE operations.job_part_usages (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        job_part_id     uuid NOT NULL REFERENCES operations.job_parts(id) ON DELETE CASCADE,
        team_member_id  uuid NOT NULL REFERENCES hr.team_members(id) ON DELETE RESTRICT,
        quantity        numeric(12,3) NOT NULL,
        notes           text,
        occurred_at     timestamptz NOT NULL DEFAULT now(),
        created_at      timestamptz NOT NULL DEFAULT now(),
        created_by      uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT chk_job_part_usages_quantity_positive CHECK (quantity > 0)
      );
      CREATE INDEX idx_job_part_usages_job_part_id ON operations.job_part_usages (job_part_id);
      CREATE INDEX idx_job_part_usages_team_member_id ON operations.job_part_usages (team_member_id);

      -- Immutable audit trail of who used what, when -- same append-only
      -- pattern as hr.clock_attendance/hr.work_progress_updates elsewhere
      -- in this schema; a correction is a new (possibly negative-offset --
      -- no, quantity is CHECK > 0, so a correction is a smaller/larger
      -- future entry, not an edit) row, never a mutation of history.
      CREATE OR REPLACE FUNCTION operations.reject_job_part_usage_mutation()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'operations.job_part_usages is an immutable append-only log; insert a new row instead of modifying history';
      END; $$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_job_part_usages_append_only
        BEFORE UPDATE OR DELETE ON operations.job_part_usages
        FOR EACH ROW EXECUTE FUNCTION operations.reject_job_part_usage_mutation();

      -- Bridge: a usage row rolls up into its parent job_parts row exactly
      -- the way a direct UPDATE from JobPartService.use() used to --
      -- through the SAME existing quantity_used column, the SAME existing
      -- status-transition trigger, and the SAME existing quantity
      -- constraints, so nothing downstream (GENERATED total_cost, the
      -- Work Order summary rollup, completed-Work-Order restrictions)
      -- needs to change at all.
      CREATE OR REPLACE FUNCTION operations.job_part_usages_after_insert()
      RETURNS trigger AS $$
      BEGIN
        UPDATE operations.job_parts
        SET quantity_used = quantity_used + NEW.quantity,
            status = 'used',
            used_at = COALESCE(used_at, NEW.occurred_at)
        WHERE id = NEW.job_part_id;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_job_part_usages_after_insert
        AFTER INSERT ON operations.job_part_usages
        FOR EACH ROW EXECUTE FUNCTION operations.job_part_usages_after_insert();
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_job_part_usages_after_insert ON operations.job_part_usages;
      DROP FUNCTION IF EXISTS operations.job_part_usages_after_insert();
      DROP TRIGGER IF EXISTS trg_job_part_usages_append_only ON operations.job_part_usages;
      DROP FUNCTION IF EXISTS operations.reject_job_part_usage_mutation();
      DROP TABLE IF EXISTS operations.job_part_usages;
    `);
    }
}
exports.JobPartUsageAttribution1788498000000 = JobPartUsageAttribution1788498000000;
