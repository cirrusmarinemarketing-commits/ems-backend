import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v227 -- Stock Adjustment Critical Defect
// Remediation", SA-1): fixes the Critical defect confirmed in v226's
// audit (inventory_backend_database_audit.md) by correcting TWO
// out-of-band, untracked database objects -- neither created by any
// migration in this repository (confirmed: grepped the full
// apps/ems-api/ tree for every identifier involved -- zero hits outside
// the live schema dump and, for the first function below, this
// migration's own sibling, 1788541000000-InventoryStockAdjustments.ts).
//
// Phase 1 investigation (this round) found the v226 root cause was real
// but incomplete -- a second, independently-blocking defect exists that
// the v226 audit (a static, read-only pass) did not surface, and this
// round only found by actually exercising the approval path against a
// real scratch database rather than only reading trigger source in
// isolation.
//
// --- Defect 1: stock_adjustment_lines_reserve() reads dead columns ---
// Migration 1788541000000-InventoryStockAdjustments.ts -- unmodified in
// this repository since its first commit (confirmed via `git log` on
// that file) -- creates inventory.stock_adjustment_lines with exactly
// six columns (id, adjustment_id, lot_id, part_id, quantity,
// created_at) and defines stock_adjustment_lines_reserve() to reserve
// directly off NEW.quantity. The live reference database (the one
// schema_dump_52(with_data).sql was taken from) carries two EXTRA
// columns on that table, quantity_before/quantity_after (both
// DEFAULT 0, confirmed in its own CREATE TABLE text), and a live
// stock_adjustment_lines_reserve() body that prefers
// (quantity_before - quantity_after) whenever both are non-NULL.
// core.schema_migrations in that same dump records
// InventoryStockAdjustments1788541000000 as already executed, so this
// is not a case of an old migration never having run -- the live
// reference database was altered OUT OF BAND, after that migration
// ran, by something this repository's tracked history has no record
// of. Because quantity_before/quantity_after both DEFAULT to 0 (not
// NULL), and neither StockAdjustmentLine (the entity never declares
// them) nor stock-adjustments.service.ts's createAdjustment() ever
// sets them, every real insert leaves both at 0, so the live trigger's
// "if both are non-NULL" branch always fires, computing
// v_diff := 0 - 0 = 0, failing the `v_diff > 0` guard and skipping the
// entire reservation step.
//
// --- Defect 2 (found THIS round, not in v226): a second, competing
// lifecycle trigger blocks approval outright ---
// inventory.stock_adjustments also carries a live
// trg_stock_adjustment_lifecycle trigger (BEFORE DELETE OR UPDATE)
// calling guard_stock_adjustment_lifecycle() -- also absent from every
// migration in this repository. That function unconditionally raises
// "stock_adjustment % is % and can no longer be changed" whenever
// OLD.status <> 'draft'. The current Backend's AdjustmentStatus enum
// (re-exported from RequisitionStatus: pending/approved/rejected/
// expired) never produces 'draft' -- createAdjustment() always inserts
// status: AdjustmentStatus.PENDING -- even though the underlying DB
// enum inventory.request_status does still define 'draft' and
// 'cancelled' as leftover values from the same abandoned, richer
// lifecycle redesign. Because this trigger fires alphabetically before
// trg_stock_adjustments_on_status_change (the real, tracked approval
// trigger) on the same BEFORE UPDATE event, and raises unconditionally
// for any row whose status isn't 'draft' -- which is every row the
// current Backend has ever created -- it aborts the entire approval
// UPDATE statement before the real trigger logic, and before Defect
// 1's fix, ever runs. Confirmed empirically against a disposable
// scratch database (not assumed): a direct UPDATE … SET status =
// 'approved' against a 'pending' row raised exactly this exception.
// Fixing Defect 1 alone would not have made approval actually succeed.
//
// Explicitly confirmed benign and left untouched: three further
// untracked triggers found during the same investigation --
// sync_adjustment_created_by() and sync_adjustment_line_part_id()
// (BEFORE INSERT/UPDATE compat-column sync + auto-numbering, both
// written as "only act IF the real column is NULL" and the current
// service always supplies non-null createdBy/partId/lotId/quantity, so
// neither branch ever fires for a real insert) and
// release_adjustment_reservations() (AFTER DELETE, a genuinely useful
// safety net preventing orphaned active reservations if a line is ever
// deleted). None of the three blocks, alters, or duplicates any real
// stock-affecting behavior -- confirmed by reading each body in full --
// so none is touched by this migration, consistent with "fix SA-1 only."
//
// Both corrections below are CREATE OR REPLACE / DROP TRIGGER against
// out-of-band objects this repository's own migration history never
// created -- neither disables nor removes any trigger that is part of
// the actual, tracked design (trg_stock_adjustments_on_status_change,
// trg_stock_adjustments_block_approved_mutation, and
// trg_stock_adjustment_lines_block_approved_mutation are all left
// completely untouched, confirmed byte-for-byte identical between the
// migration file and the live dump before this change). Idempotent,
// introduces no new table/column/entity field/DTO field/permission,
// and keeps all stock-update logic exactly where it already lived --
// in the database trigger layer -- satisfying this task's "smallest
// correct fix" and "avoid duplicate stock-update logic" requirements.
export class FixStockAdjustmentLinesReserveTrigger1796181000000 implements MigrationInterface {
  name = 'FixStockAdjustmentLinesReserveTrigger1796181000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Defect 2 first: remove the out-of-band, untracked trigger that
    // blocks every approval/rejection outright, regardless of Defect 1.
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_stock_adjustment_lifecycle ON inventory.stock_adjustments;
    `);

    // Defect 1: restore the reserve trigger to operate on NEW.quantity
    // directly, matching the untouched 1788541000000 migration, the
    // current entity (quantity only), the DTO ("quantity to remove"),
    // and the service -- undoing the out-of-band quantity_before/
    // quantity_after drift without touching the table, the DTO, the
    // entity, the service, or any other trigger.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.stock_adjustment_lines_reserve()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_lot_available numeric;
      BEGIN
        SELECT (COALESCE(lb.balance, 0) - COALESCE((
          SELECT SUM(sr.quantity) FROM inventory.stock_reservations sr
          WHERE sr.lot_id = NEW.lot_id AND sr.status = 'active'
        ), 0))
        INTO v_lot_available
        FROM inventory.part_lot_balances lb
        WHERE lb.lot_id = NEW.lot_id AND lb.part_id = NEW.part_id;

        IF COALESCE(v_lot_available, 0) < NEW.quantity THEN
          RAISE EXCEPTION 'Insufficient available stock for part % in lot % -- requested %, available %',
            NEW.part_id, NEW.lot_id, NEW.quantity, COALESCE(v_lot_available, 0);
        END IF;

        INSERT INTO inventory.stock_reservations (source_type, source_line_id, part_id, lot_id, quantity)
        VALUES ('adjustment', NEW.id, NEW.part_id, NEW.lot_id, NEW.quantity);

        RETURN NEW;
      END;
      $$;
    `);
  }

  // True revert, not a best-effort approximation -- restores both
  // out-of-band objects exactly as this migration's up() found them
  // (confirmed character-for-character against
  // database/schema_dump_52(with_data).sql before being transcribed),
  // satisfying this task's own "if rollback is intentionally
  // unsupported, document why" by making rollback fully supported
  // instead.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.stock_adjustment_lines_reserve()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_lot_available numeric;
        v_diff numeric;
      BEGIN
        IF NEW.quantity_before IS NOT NULL AND NEW.quantity_after IS NOT NULL THEN
          v_diff := NEW.quantity_before - NEW.quantity_after;
        ELSE
          v_diff := NEW.quantity;
        END IF;

        IF v_diff > 0 THEN
          SELECT (COALESCE(lb.balance, 0) - COALESCE((
            SELECT SUM(sr.quantity) FROM inventory.stock_reservations sr
            WHERE sr.lot_id = NEW.lot_id AND sr.status = 'active'
          ), 0))
          INTO v_lot_available
          FROM inventory.part_lot_balances lb
          WHERE lb.lot_id = NEW.lot_id AND lb.part_id = NEW.part_id;

          IF COALESCE(v_lot_available, 0) < v_diff THEN
            RAISE EXCEPTION 'Insufficient available stock for part % in lot % -- requested %, available %',
              NEW.part_id, NEW.lot_id, v_diff, COALESCE(v_lot_available, 0);
          END IF;

          INSERT INTO inventory.stock_reservations (source_type, source_line_id, part_id, lot_id, quantity)
          VALUES ('adjustment', NEW.id, NEW.part_id, NEW.lot_id, v_diff);
        END IF;

        RETURN NEW;
      END;
      $$;
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.guard_stock_adjustment_lifecycle()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN
          IF OLD.status <> 'draft' THEN
            RAISE EXCEPTION 'stock_adjustment % is % and cannot be deleted', OLD.id, OLD.status USING ERRCODE = 'IV003';
          END IF;
          RETURN OLD;
        END IF;

        IF OLD.status <> 'draft' THEN
          RAISE EXCEPTION 'stock_adjustment % is % and can no longer be changed', OLD.id, OLD.status USING ERRCODE = 'IV003';
        END IF;

        IF NEW.status = 'approved' THEN
          IF NEW.approved_by IS NULL THEN
            RAISE EXCEPTION 'stock_adjustment % needs approved_by to be approved', OLD.id USING ERRCODE = 'IV004';
          END IF;
          IF NOT EXISTS (SELECT 1 FROM inventory.stock_adjustment_lines WHERE adjustment_id = OLD.id) THEN
            RAISE EXCEPTION 'stock_adjustment % has no lines', OLD.id USING ERRCODE = 'IV004';
          END IF;

          UPDATE inventory.stock_adjustment_lines l
             SET quantity_before = COALESCE(
                   CASE WHEN l.location_id IS NOT NULL THEN
                     (SELECT b.quantity_on_hand FROM inventory.stock_location_balances b
                       WHERE b.item_id = l.item_id AND b.warehouse_id = l.warehouse_id
                         AND b.location_id = l.location_id AND b.lot_id IS NOT DISTINCT FROM l.lot_id)
                   ELSE
                     (SELECT b.quantity_on_hand FROM inventory.stock_balances b
                       WHERE b.item_id = l.item_id AND b.warehouse_id = l.warehouse_id
                         AND b.lot_id IS NOT DISTINCT FROM l.lot_id)
                   END, 0)
           WHERE l.adjustment_id = OLD.id;

          NEW.approved_at := now();
        END IF;

        RETURN NEW;
      END; $$;
    `);

    await queryRunner.query(`
      CREATE TRIGGER trg_stock_adjustment_lifecycle
      BEFORE DELETE OR UPDATE ON inventory.stock_adjustments
      FOR EACH ROW EXECUTE FUNCTION inventory.guard_stock_adjustment_lifecycle();
    `);
  }
}
