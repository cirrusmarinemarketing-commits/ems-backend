// claude_prompt.txt ("Rework the Cirrus inventory system to the new
// design"): first of six migrations. Drops every inventory table/type that
// has no place in the new design and was never referenced by any live row
// outside the inventory schema -- confirmed table-by-table against
// schema_dump_38(with_data).sql and the live database before writing this
// (see inventory_new.md for the full dependency audit). Every table
// dropped here has 0 rows live and 0 external foreign keys pointing at it.
//
// Dropped because the new design has no equivalent feature: borrow_* (the
// old borrow/return flow is superseded by the new Requisition+Return
// flow), stock_adjustments/_lines (the task says correct mistakes only by
// a new receiving, not an adjustment document), stock_counts/_lines
// (physical count/audit, not mentioned), stock_disposals/_lines (not
// mentioned), stock_transfers/_lines and stock_location_balances
// (warehouse-to-warehouse transfer and per-location balance -- dropped per
// the confirmed "single-location, no warehouse/location" decision),
// supplier_returns/_lines (returns to an external supplier -- a different
// concept from the new design's "Return", which is a requisitioner
// returning issued stock), pending_receipts/_lines (a draft-receipt
// staging concept; the new design's receiving has no approval/draft
// step), item_suppliers (supplier moves to being a per-lot field, not an
// item-level relationship table), item_units (serialized/by-unit tracking,
// not in the new design), item_equivalent_groups (orphaned once items'
// equivalent_group_id column is dropped in the next migration).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryRedesignDropLegacy1788534000000 implements MigrationInterface {
  name = 'InventoryRedesignDropLegacy1788534000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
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

  public async down(): Promise<void> {
    // Not reversible: every table/type dropped above held 0 rows, so there
    // is no data to lose, but recreating the old warehouse-aware,
    // multi-feature schema this round deliberately replaces is out of
    // scope for an automatic revert. Roll back by restoring
    // schema_dump_38(with_data).sql's definitions for these objects if the
    // whole redesign needs to be undone.
  }
}
