"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryLotsAndSuppliers1788540000000 = void 0;
class InventoryLotsAndSuppliers1788540000000 {
    constructor() {
        this.name = 'InventoryLotsAndSuppliers1788540000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`CREATE SEQUENCE inventory.lot_no_seq;`);
        await queryRunner.query(`
      ALTER TABLE inventory.lots
        ADD COLUMN po_number text,
        ADD COLUMN supplier_id uuid REFERENCES procurement.suppliers(id) ON DELETE SET NULL,
        ADD COLUMN updated_by uuid REFERENCES core.users(id),
        ADD COLUMN updated_at timestamptz;
    `);
        await queryRunner.query(`
      ALTER TABLE inventory.lots
        ALTER COLUMN po_number SET NOT NULL,
        ALTER COLUMN lot_no SET DEFAULT ('LOT-' || lpad(nextval('inventory.lot_no_seq')::text, 6, '0')),
        DROP COLUMN supplier;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE inventory.lots
        ADD COLUMN supplier text,
        ALTER COLUMN lot_no DROP DEFAULT,
        DROP COLUMN po_number,
        DROP COLUMN supplier_id,
        DROP COLUMN updated_by,
        DROP COLUMN updated_at;
    `);
        await queryRunner.query(`DROP SEQUENCE inventory.lot_no_seq;`);
    }
}
exports.InventoryLotsAndSuppliers1788540000000 = InventoryLotsAndSuppliers1788540000000;
