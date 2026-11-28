"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StockMovementWorkOrderAndActor1788500000000 = void 0;
class StockMovementWorkOrderAndActor1788500000000 {
    constructor() {
        this.name = 'StockMovementWorkOrderAndActor1788500000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE inventory.stock_movements
        ADD COLUMN work_order_id uuid REFERENCES operations.work_orders(id) ON DELETE SET NULL,
        ADD COLUMN performed_by_team_member_id uuid REFERENCES hr.team_members(id) ON DELETE SET NULL;
      CREATE INDEX idx_stock_movements_work_order_id ON inventory.stock_movements (work_order_id);
      CREATE INDEX idx_stock_movements_performed_by_team_member_id ON inventory.stock_movements (performed_by_team_member_id);

      ALTER TABLE operations.job_parts
        ADD COLUMN issued_by_team_member_id uuid REFERENCES hr.team_members(id) ON DELETE SET NULL;
      CREATE INDEX idx_job_parts_issued_by_team_member_id ON operations.job_parts (issued_by_team_member_id);

      ALTER TABLE inventory.items
        ADD CONSTRAINT chk_items_quantity_on_hand_nonnegative CHECK (quantity_on_hand >= 0);

      -- Backfill: only where provably resolvable, never guessed.
      -- inventory.stock_movements is append-only (trg_stock_movements_append_only
      -- rejects any UPDATE/DELETE outright, unconditionally, regardless of
      -- which columns change) -- this one-time administrative backfill of
      -- the two brand-new, previously-nonexistent columns is the documented
      -- exception (JOB_PARTS_OPERATIONS_IMPLEMENTATION_SPEC.md §18 step 2/3:
      -- "a one-time administrative script run once... not an ongoing write
      -- path"), so the trigger is disabled for the duration of these two
      -- statements only and re-enabled immediately after, still inside this
      -- migration's own transaction.
      ALTER TABLE inventory.stock_movements DISABLE TRIGGER trg_stock_movements_append_only;

      UPDATE inventory.stock_movements sm
      SET work_order_id = jp.work_order_id
      FROM operations.job_parts jp
      WHERE sm.reference_type = 'job_part'
        AND sm.reference_id = jp.id
        AND jp.work_order_id IS NOT NULL
        AND sm.work_order_id IS NULL;

      UPDATE inventory.stock_movements sm
      SET performed_by_team_member_id = tm.id
      FROM hr.team_members tm
      WHERE tm.user_id = sm.performed_by
        AND sm.performed_by_team_member_id IS NULL;

      ALTER TABLE inventory.stock_movements ENABLE TRIGGER trg_stock_movements_append_only;

      -- Mirror the same backfill onto job_parts.issued_by_team_member_id
      -- itself, so a pre-existing row's "most recent actor" is also
      -- populated, not just the historical ledger rows.
      UPDATE operations.job_parts jp
      SET issued_by_team_member_id = tm.id
      FROM hr.team_members tm
      WHERE tm.user_id = jp.issued_by
        AND jp.issued_by_team_member_id IS NULL;

      -- Bridge trigger: now also copies the two new columns. Still pure
      -- field propagation off NEW -- no SELECT/lookup of any kind added.
      CREATE OR REPLACE FUNCTION operations.job_parts_stock_movement()
      RETURNS trigger AS $$
      DECLARE
        issued_delta   numeric(12,3) := NEW.quantity_issued  - OLD.quantity_issued;
        returned_delta numeric(12,3) := NEW.quantity_returned - OLD.quantity_returned;
      BEGIN
        IF NEW.item_id IS NULL THEN
          RETURN NEW;
        END IF;

        IF issued_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      CREATE OR REPLACE FUNCTION operations.job_parts_stock_movement()
      RETURNS trigger AS $$
      DECLARE
        issued_delta   numeric(12,3) := NEW.quantity_issued  - OLD.quantity_issued;
        returned_delta numeric(12,3) := NEW.quantity_returned - OLD.quantity_returned;
      BEGIN
        IF NEW.item_id IS NULL THEN
          RETURN NEW;
        END IF;

        IF issued_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by)
          VALUES (NEW.item_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_movements
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by)
          VALUES (NEW.item_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;

      ALTER TABLE inventory.items DROP CONSTRAINT IF EXISTS chk_items_quantity_on_hand_nonnegative;

      DROP INDEX IF EXISTS operations.idx_job_parts_issued_by_team_member_id;
      ALTER TABLE operations.job_parts DROP COLUMN IF EXISTS issued_by_team_member_id;

      DROP INDEX IF EXISTS inventory.idx_stock_movements_performed_by_team_member_id;
      DROP INDEX IF EXISTS inventory.idx_stock_movements_work_order_id;
      ALTER TABLE inventory.stock_movements DROP COLUMN IF EXISTS performed_by_team_member_id;
      ALTER TABLE inventory.stock_movements DROP COLUMN IF EXISTS work_order_id;
    `);
    }
}
exports.StockMovementWorkOrderAndActor1788500000000 = StockMovementWorkOrderAndActor1788500000000;
