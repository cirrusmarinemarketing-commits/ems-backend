// [v64 — Job Parts Stock Integration] Closes the gap where Job Part
// Issue/Return posted rows into inventory.stock_ledger with
// warehouse_id = NULL, so inventory.sync_stock_balance() (AFTER INSERT on
// stock_ledger) never updated inventory.stock_balances and QOH never
// changed for Job-Part-driven activity (root-caused in PROGRESS_LOG.md
// v63; fixed here).
//
// Warehouse design decision: checked every existing table for a
// Work-Order/Project/Job-Part -> warehouse relationship first (schema_dump.sql,
// full text search for "warehouse_id") — none exists anywhere in this
// schema. The only tables that reference a warehouse today are the
// inventory-internal ones (stock_ledger, stock_balances, stock_reservations,
// item_units.current_warehouse_id, requisition_lines, stock_transfers,
// warehouse_locations). Given no reusable relationship exists, the minimum
// schema change is one nullable column here, following the exact same
// pattern this schema already uses for "who/what performed this line's
// most recent stock action" (issued_by, issued_by_team_member_id) — a
// warehouse is chosen once (at Issue time), and Return reuses the same
// value automatically (see JobPartService.issue()/return()), since
// physically returning stock to a DIFFERENT warehouse than it was issued
// from would be a transfer, not a return, and that's not a Job Part
// concept this schema or task asks for.
//
// Two changes:
//   1. operations.job_parts gains warehouse_id (nullable, ON DELETE SET
//      NULL — a warehouse being deactivated/removed must never block or
//      corrupt historical Job Part data). NOT backfilled: every existing
//      row's real warehouse is genuinely unknown (issued/returned before
//      warehouse tracking existed at all) and is never guessed — stays
//      NULL, exactly the "handle historical rows safely, do not silently
//      rewrite them" instruction. inventory.stock_ledger itself is
//      untouched by this migration; its own pre-existing NULL-warehouse
//      rows are permanent, real, append-only history, left exactly as
//      they are.
//   2. operations.job_parts_stock_movement() (the trigger that posts
//      Issue/Return activity into inventory.stock_ledger, already updated
//      once before by 1788500000000-StockMovementWorkOrderAndActor to
//      carry work_order_id/issued_by_team_member_id) is updated ONE more
//      time to also carry NEW.warehouse_id — the same "pure field
//      propagation off NEW, no SELECT/lookup added" shape as before, not
//      a logic rewrite. inventory.stock_ledger is targeted directly (the
//      table this trigger has actually inserted into since the external
//      inventory-schema migration found in v61 — inventory.stock_movements
//      no longer exists at all). trg_stock_movements_append_only and
//      inventory.sync_stock_balance() are both untouched.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class JobPartWarehouseIntegration1788501000000 implements MigrationInterface {
  name = 'JobPartWarehouseIntegration1788501000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.job_parts
        ADD COLUMN warehouse_id uuid REFERENCES inventory.warehouses(id) ON DELETE SET NULL;
      CREATE INDEX idx_job_parts_warehouse_id ON operations.job_parts (warehouse_id);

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
          INSERT INTO inventory.stock_ledger
            (item_id, warehouse_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, NEW.warehouse_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_ledger
            (item_id, warehouse_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, NEW.warehouse_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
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
          INSERT INTO inventory.stock_ledger
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'issue', -issued_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        IF returned_delta > 0 THEN
          INSERT INTO inventory.stock_ledger
            (item_id, movement_type, quantity, unit_cost_at_movement, reference_type, reference_id, performed_by, work_order_id, performed_by_team_member_id)
          VALUES (NEW.item_id, 'return', returned_delta, NEW.unit_cost, 'job_part', NEW.id, NEW.issued_by, NEW.work_order_id, NEW.issued_by_team_member_id);
        END IF;

        RETURN NEW;
      END; $$ LANGUAGE plpgsql;

      DROP INDEX IF EXISTS operations.idx_job_parts_warehouse_id;
      ALTER TABLE operations.job_parts DROP COLUMN IF EXISTS warehouse_id;
    `);
  }
}
