"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryStockAdjustments1788541000000 = void 0;
// claude_prompt.txt ("Round 11: Stock adjustments"), Task 1: a new request
// type that REDUCES stock on a specific lot, following the structure and
// triggers of the requisitions tables exactly, reusing the existing
// reservation/ledger/immutability mechanisms rather than inventing new
// ones.
//
// Task 1's own stop-gate ("if the existing reservation or ledger design
// cannot support a lot-specific reduction without a bigger change, stop
// and tell me") was evaluated against the live trigger/function bodies
// before writing this file: inventory.stock_reservations (table, enum,
// status lifecycle), inventory.block_mutation_of_approved_header() (table-
// agnostic via TG_TABLE_NAME, reused unmodified below), and the
// one-dedicated-function-per-line-table pattern that requisition_lines/
// sale_lines/return_lines already each have of their own, are all directly
// reusable as-is. The only new piece is
// inventory.stock_adjustment_lines_reserve() -- the same KIND of per-table
// reserve trigger every other line table already has, just checking one
// named lot's own availability instead of calling fifo_reserve() across
// lots (fifo_reserve() picks which lots to draw from; an adjustment names
// its lot explicitly, so there is nothing for it to pick). No bigger
// change to the shared mechanism was needed, so this was not stopped on.
//
// Enum-sequencing was verified directly on a disposable scratch database
// before writing this (not assumed): Postgres's "unsafe use of new enum
// value" restriction (55P04) only fires when a new ALTER TYPE ... ADD
// VALUE is actually used in data (an INSERT/cast) inside the same
// transaction that added it -- NOT when a CREATE FUNCTION body merely
// contains the value as text. This migration's up() only adds the enum
// values and creates functions/triggers (no row insert using them), so
// running it as one single transaction is safe.
class InventoryStockAdjustments1788541000000 {
    constructor() {
        this.name = 'InventoryStockAdjustments1788541000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`ALTER TYPE inventory.ledger_movement_type ADD VALUE 'adjustment';`);
        await queryRunner.query(`ALTER TYPE inventory.reservation_source_type ADD VALUE 'adjustment';`);
        await queryRunner.query(`ALTER TYPE inventory.ledger_source_type ADD VALUE 'adjustment';`);
        // --- stock_adjustments / stock_adjustment_lines ---
        // Same header shape as inventory.requisitions (status, created by and
        // time, expiry, evidence image, reviewed_by/reviewed_at), plus the
        // required `reason` this request type needs that requisitions don't.
        await queryRunner.query(`
      CREATE TABLE inventory.stock_adjustments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        created_by uuid NOT NULL REFERENCES core.users(id),
        status inventory.request_status NOT NULL DEFAULT 'pending',
        reviewed_by uuid REFERENCES core.users(id),
        reviewed_at timestamptz,
        reason text NOT NULL,
        evidence_image_path text,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
      );
    `);
        await queryRunner.query(`
      CREATE TABLE inventory.stock_adjustment_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        adjustment_id uuid NOT NULL REFERENCES inventory.stock_adjustments(id) ON DELETE CASCADE,
        lot_id uuid NOT NULL REFERENCES inventory.lots(id) ON DELETE RESTRICT,
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_stock_adjustment_lines_adjustment_id ON inventory.stock_adjustment_lines(adjustment_id);
    `);
        // --- reservation on create: single named lot, not FIFO across lots ---
        // Mirrors fifo_reserve()'s own per-lot availability math (lot balance
        // minus whatever is already actively reserved against that lot), but
        // for exactly the one (part_id, lot_id) pair the line names, and
        // raises instead of looking for another lot to draw from.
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
        await queryRunner.query(`
      CREATE TRIGGER trg_stock_adjustment_lines_reserve
      AFTER INSERT ON inventory.stock_adjustment_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.stock_adjustment_lines_reserve();
    `);
        // --- approval processing (same shape as requisitions_on_status_change) ---
        // On approval: posts a NEGATIVE stock_ledger row per consumed
        // reservation, movement_type/source_document_type = 'adjustment',
        // actor = the reviewer. On rejected/expired: releases the reservation.
        await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.stock_adjustments_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_res record;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a stock adjustment after its 24-hour expiry';
          END IF;

          FOR v_res IN
            SELECT sr.* FROM inventory.stock_reservations sr
            JOIN inventory.stock_adjustment_lines sal ON sal.id = sr.source_line_id
            WHERE sal.adjustment_id = NEW.id AND sr.source_type = 'adjustment' AND sr.status = 'active'
          LOOP
            INSERT INTO inventory.stock_ledger (
              part_id, lot_id, movement_type, quantity,
              source_document_type, source_document_id, source_document_line_id, actor
            ) VALUES (
              v_res.part_id, v_res.lot_id, 'adjustment', -v_res.quantity,
              'adjustment', NEW.id, v_res.source_line_id, NEW.reviewed_by
            );
            UPDATE inventory.stock_reservations SET status = 'consumed' WHERE id = v_res.id;
          END LOOP;
        ELSIF NEW.status IN ('rejected', 'expired') THEN
          UPDATE inventory.stock_reservations sr
          SET status = 'released'
          FROM inventory.stock_adjustment_lines sal
          WHERE sal.id = sr.source_line_id AND sal.adjustment_id = NEW.id
            AND sr.source_type = 'adjustment' AND sr.status = 'active';
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
        await queryRunner.query(`
      CREATE TRIGGER trg_stock_adjustments_on_status_change
      BEFORE UPDATE ON inventory.stock_adjustments
      FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status)
      EXECUTE FUNCTION inventory.stock_adjustments_on_status_change();
    `);
        // --- DB-level approval immutability ---
        // inventory.block_mutation_of_approved_header() already exists
        // (table-agnostic via TG_TABLE_NAME) and is reused unmodified here --
        // not redefined, not touched.
        await queryRunner.query(`
      CREATE TRIGGER trg_stock_adjustments_block_approved_mutation
      BEFORE UPDATE OR DELETE ON inventory.stock_adjustments
      FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_approved_header();
    `);
        await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.block_mutation_of_approved_adjustment_line()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_status inventory.request_status;
      BEGIN
        SELECT status INTO v_status FROM inventory.stock_adjustments WHERE id = COALESCE(NEW.adjustment_id, OLD.adjustment_id);
        IF v_status = 'approved' THEN
          RAISE EXCEPTION 'Lines of an approved stock adjustment cannot be modified or deleted';
        END IF;
        RETURN COALESCE(NEW, OLD);
      END;
      $$;
    `);
        await queryRunner.query(`
      CREATE TRIGGER trg_stock_adjustment_lines_block_approved_mutation
      BEFORE UPDATE OR DELETE ON inventory.stock_adjustment_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_approved_adjustment_line();
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_adjustment_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_adjustments;`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.block_mutation_of_approved_adjustment_line();`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.stock_adjustments_on_status_change();`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.stock_adjustment_lines_reserve();`);
        // Postgres has no DROP VALUE for an enum -- the three ADD VALUEs below
        // cannot be reversed by this down(). Left in place deliberately rather
        // than guessing a workaround (e.g. recreating the type), per the
        // standing rule not to invent behavior beyond what was ordered. Noted
        // here and in the final report.
    }
}
exports.InventoryStockAdjustments1788541000000 = InventoryStockAdjustments1788541000000;
