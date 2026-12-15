// claude_prompt.txt ("Rework the Cirrus inventory system to the new
// design"): third of six migrations. Drops every remaining old
// transactional table (all confirmed 0 rows, 0 external references --
// see inventory_new.md) so the new lot/ledger/request tables can be built
// clean, then creates the new Lots and Receiving tables.
//
// "1 receiving document = 1 lot. ... One lot can contain many parts (many
// lines)" -- collapses the old purchase_receipts + purchase_receipt_lines
// + item_lots (one lot per item) into one lot header (inventory.lots,
// using the PO number as the lot number) with many lines
// (inventory.lot_lines, one per part received into that lot).
//
// "Receiving needs no approval, but the person who did it must be
// recorded" -- no status/workflow column at all, just received_by.
//
// "A lot stores: ... selling price per unit at the time of receiving
// (historical record)" -- lot_lines.selling_price_snapshot, separate from
// inventory.items.unit_price (the live master price). "If changed, the
// master price changes system-wide, but prices recorded in older lots do
// not change" -- confirmed by keeping these as two independent columns,
// one immutable per lot line, one live on the part.
//
// "Keep a price change log: old price, new price, updated_at, updated_by"
// -- inventory.part_price_log, populated by a trigger on every actual
// change to items.unit_price (not just from receiving -- this also
// catches the rare case of a direct price edit), so the log can never be
// bypassed by forgetting to call it from the API layer. The trigger reads
// NEW.updated_by, which the application must set on every UPDATE that
// changes unit_price.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryRedesignLotsAndReceiving1788536000000 implements MigrationInterface {
  name = 'InventoryRedesignLotsAndReceiving1788536000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- drop remaining old transactional tables (0 rows, nothing external
    // references them) ---
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.requisition_lines;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.requisitions;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_reservations;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_balances;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_ledger;`);
    // item_units couldn't be dropped in InventoryRedesignDropLegacy because
    // this old stock_ledger still had a FK to it -- safe now.
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.item_units;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.item_unit_status;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.purchase_receipt_lines;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.purchase_receipts;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.item_lots;`);

    await queryRunner.query(`DROP TYPE IF EXISTS inventory.requisition_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.stock_reservation_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.reservation_reference_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.movement_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.movement_reference_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.purchase_receipt_status;`);

    // --- lots (receiving document header) ---
    await queryRunner.query(`
      CREATE TABLE inventory.lots (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        lot_no text NOT NULL,
        supplier text,
        received_by uuid NOT NULL REFERENCES core.users(id),
        received_at timestamptz NOT NULL DEFAULT now(),
        note text,
        image_path text,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_lots_lot_no UNIQUE (lot_no)
      );
    `);

    // --- lot_lines (one per part received in that lot) ---
    await queryRunner.query(`
      CREATE TABLE inventory.lot_lines (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        lot_id uuid NOT NULL REFERENCES inventory.lots(id) ON DELETE CASCADE,
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        cost_per_unit numeric(14,2) NOT NULL CHECK (cost_per_unit >= 0),
        selling_price_snapshot numeric(14,2) NOT NULL CHECK (selling_price_snapshot >= 0),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_lot_lines_lot_id ON inventory.lot_lines(lot_id);
      CREATE INDEX idx_inventory_lot_lines_part_id ON inventory.lot_lines(part_id);
    `);

    // --- part_price_log ---
    await queryRunner.query(`
      CREATE TABLE inventory.part_price_log (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        old_price numeric(14,2) NOT NULL,
        new_price numeric(14,2) NOT NULL,
        updated_by uuid NOT NULL REFERENCES core.users(id),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_part_price_log_part_id ON inventory.part_price_log(part_id);
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.items_log_price_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        IF NEW.unit_price IS DISTINCT FROM OLD.unit_price THEN
          IF NEW.updated_by IS NULL THEN
            RAISE EXCEPTION 'updated_by must be set when changing unit_price';
          END IF;
          INSERT INTO inventory.part_price_log (part_id, old_price, new_price, updated_by)
          VALUES (NEW.id, OLD.unit_price, NEW.unit_price, NEW.updated_by);
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_items_log_price_change
      AFTER UPDATE ON inventory.items
      FOR EACH ROW EXECUTE FUNCTION inventory.items_log_price_change();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_items_log_price_change ON inventory.items;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.items_log_price_change();`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.part_price_log;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.lot_lines;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.lots;`);
    // The dropped legacy tables above are not restored -- see
    // InventoryRedesignDropLegacy1788534000000's down() for why.
  }
}
