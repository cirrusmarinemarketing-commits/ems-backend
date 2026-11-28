// claude_prompt.txt ("Rework the Cirrus inventory system to the new
// design"): fourth of six migrations. New, simplified inventory.stock_ledger
// -- no warehouse_id/location_id (confirmed decision: single-location, no
// warehouse/location concept), and insert-only (no UPDATE/DELETE),
// enforced at the database level by a trigger that rejects both
// unconditionally -- the same technique the old stock_ledger already used
// (inventory.reject_stock_movement_mutation(), confirmed live before this
// round; not reused verbatim since that table is dropped, but the pattern
// is identical).
//
// "Core fields: part, lot, movement type, quantity (+/-), source document
// and document line, actor, time." Lot is NOT NULL: every movement this
// design produces (receipt, requisition issue, return, sale) always has a
// specific lot behind it -- FIFO picking happens at request time (next
// migration), so by the time anything reaches the ledger, the lot is
// already known.
//
// "Receiving writes to the ledger immediately" -- enforced here via a
// trigger on lot_lines (AFTER INSERT), so every lot line that commits
// automatically produces its ledger row in the same transaction; nothing
// in the application layer can create a lot line without one.
//
// "Balance = sum of the ledger per part (per lot where needed)" -- two
// plain views, not materialized, not a separately-maintained table: at
// this system's actual scale (every inventory table is currently 0 rows)
// a live aggregate is simplest and can never drift from the ledger by
// construction, unlike a trigger-synced balance column would.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryRedesignStockLedger1788537000000 implements MigrationInterface {
  name = 'InventoryRedesignStockLedger1788537000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE inventory.ledger_movement_type AS ENUM ('receipt', 'requisition', 'return', 'sale');
    `);
    await queryRunner.query(`
      CREATE TYPE inventory.ledger_source_type AS ENUM ('lot', 'requisition', 'return', 'sale');
    `);

    await queryRunner.query(`
      CREATE TABLE inventory.stock_ledger (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        lot_id uuid NOT NULL REFERENCES inventory.lots(id) ON DELETE RESTRICT,
        movement_type inventory.ledger_movement_type NOT NULL,
        quantity numeric(12,3) NOT NULL CHECK (quantity <> 0),
        source_document_type inventory.ledger_source_type NOT NULL,
        source_document_id uuid NOT NULL,
        source_document_line_id uuid NOT NULL,
        actor uuid NOT NULL REFERENCES core.users(id),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_stock_ledger_part_id ON inventory.stock_ledger(part_id);
      CREATE INDEX idx_inventory_stock_ledger_lot_id ON inventory.stock_ledger(lot_id);
      CREATE INDEX idx_inventory_stock_ledger_source ON inventory.stock_ledger(source_document_type, source_document_id);
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.reject_stock_ledger_mutation()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        RAISE EXCEPTION 'inventory.stock_ledger is insert-only -- % is not permitted', TG_OP;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_stock_ledger_append_only
      BEFORE UPDATE OR DELETE ON inventory.stock_ledger
      FOR EACH ROW EXECUTE FUNCTION inventory.reject_stock_ledger_mutation();
    `);

    // Receiving posts to the ledger immediately, atomically with the lot
    // line itself.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.lot_lines_post_ledger()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_received_by uuid;
      BEGIN
        SELECT received_by INTO v_received_by FROM inventory.lots WHERE id = NEW.lot_id;

        INSERT INTO inventory.stock_ledger (
          part_id, lot_id, movement_type, quantity,
          source_document_type, source_document_id, source_document_line_id, actor
        ) VALUES (
          NEW.part_id, NEW.lot_id, 'receipt', NEW.quantity,
          'lot', NEW.lot_id, NEW.id, v_received_by
        );
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_lot_lines_post_ledger
      AFTER INSERT ON inventory.lot_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.lot_lines_post_ledger();
    `);

    // Balance views.
    await queryRunner.query(`
      CREATE VIEW inventory.part_lot_balances AS
      SELECT part_id, lot_id, SUM(quantity)::numeric(12,3) AS balance
      FROM inventory.stock_ledger
      GROUP BY part_id, lot_id;
    `);
    await queryRunner.query(`
      CREATE VIEW inventory.part_balances AS
      SELECT part_id, SUM(quantity)::numeric(12,3) AS balance
      FROM inventory.stock_ledger
      GROUP BY part_id;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW IF EXISTS inventory.part_balances;`);
    await queryRunner.query(`DROP VIEW IF EXISTS inventory.part_lot_balances;`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_lot_lines_post_ledger ON inventory.lot_lines;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.lot_lines_post_ledger();`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_stock_ledger_append_only ON inventory.stock_ledger;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.reject_stock_ledger_mutation();`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_ledger;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.ledger_source_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.ledger_movement_type;`);
  }
}
