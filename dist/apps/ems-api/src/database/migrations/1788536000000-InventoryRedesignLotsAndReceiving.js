"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryRedesignLotsAndReceiving1788536000000 = void 0;
class InventoryRedesignLotsAndReceiving1788536000000 {
    constructor() {
        this.name = 'InventoryRedesignLotsAndReceiving1788536000000';
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
        await queryRunner.query(`DROP TRIGGER IF EXISTS trg_items_log_price_change ON inventory.items;`);
        await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.items_log_price_change();`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.part_price_log;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.lot_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.lots;`);
        // The dropped legacy tables above are not restored -- see
        // InventoryRedesignDropLegacy1788534000000's down() for why.
    }
}
exports.InventoryRedesignLotsAndReceiving1788536000000 = InventoryRedesignLotsAndReceiving1788536000000;
