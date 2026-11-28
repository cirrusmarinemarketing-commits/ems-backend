"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryRedesignDropLegacy1788534000000 = void 0;
class InventoryRedesignDropLegacy1788534000000 {
    constructor() {
        this.name = 'InventoryRedesignDropLegacy1788534000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.borrow_returns;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.borrow_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.borrow_records;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_adjustment_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_adjustments;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_count_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_counts;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_disposal_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_disposals;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_transfer_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_transfers;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.stock_location_balances;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.supplier_return_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.supplier_returns;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.pending_receipt_lines;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.pending_receipts;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.item_suppliers;`);
        // item_units is NOT dropped here -- the old inventory.stock_ledger
        // still has a FK to it (stock_ledger_item_unit_id_fkey), and that
        // table isn't dropped until InventoryRedesignLotsAndReceiving. Dropped
        // there instead, right after the old stock_ledger goes.
        // item_equivalent_groups is dropped here, before the next migration
        // removes items.equivalent_group_id -- the column's FK would otherwise
        // block this drop.
        await queryRunner.query(`ALTER TABLE inventory.items DROP COLUMN IF EXISTS equivalent_group_id;`);
        await queryRunner.query(`DROP TABLE IF EXISTS inventory.item_equivalent_groups;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.borrow_status;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.stock_adjustment_status;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.stock_count_status;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.stock_disposal_status;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.stock_transfer_status;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.supplier_return_status;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.pending_receipt_status;`);
        await queryRunner.query(`DROP TYPE IF EXISTS inventory.pending_receipt_source;`);
        // item_unit_status is dropped in InventoryRedesignLotsAndReceiving,
        // right after item_units itself (see that migration for why).
    }
    async down() {
        // Not reversible: every table/type dropped above held 0 rows, so there
        // is no data to lose, but recreating the old warehouse-aware,
        // multi-feature schema this round deliberately replaces is out of
        // scope for an automatic revert. Roll back by restoring
        // schema_dump_38(with_data).sql's definitions for these objects if the
        // whole redesign needs to be undone.
    }
}
exports.InventoryRedesignDropLegacy1788534000000 = InventoryRedesignDropLegacy1788534000000;
