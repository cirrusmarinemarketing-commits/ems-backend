import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("EMS Backend -- v232 Inventory Fields Implementation
// (Phase 1)"): adds the 10 fields identified as missing end-to-end by
// the v232 Current Inventory Field Compatibility Re-Audit
// (stock-system/docs/v232-current-inventory-field-reaudit.md) --
// borrower_name/note on inventory.requisitions; returner_name/
// actual_return_date/note on inventory.returns; customer_phone/
// customer_tax_id/customer_address/payment_method/note on
// inventory.sales. All 10 columns are nullable, additive only -- no
// existing column, index, constraint, or trigger on any of these three
// tables is touched. inventory.return_lines (the condition field) is
// explicitly out of scope for this migration -- see that task's own
// "Explicitly Excluded Work" section.
//
// actual_return_date is typed `date`, not `timestamp with time zone`,
// matching this same migration file's own
// RequisitionExpectedReturnDate1796184000000 precedent for exactly this
// kind of field (a calendar date with no meaningful time-of-day). Every
// other new column is `text`, matching the task's own explicit column
// type list.
export class InventoryDocumentFieldsV2321796186000000 implements MigrationInterface {
  name = 'InventoryDocumentFieldsV2321796186000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE inventory.requisitions
        ADD COLUMN borrower_name text,
        ADD COLUMN note text;
    `);

    await queryRunner.query(`
      ALTER TABLE inventory.returns
        ADD COLUMN returner_name text,
        ADD COLUMN actual_return_date date,
        ADD COLUMN note text;
    `);

    await queryRunner.query(`
      ALTER TABLE inventory.sales
        ADD COLUMN customer_phone text,
        ADD COLUMN customer_tax_id text,
        ADD COLUMN customer_address text,
        ADD COLUMN payment_method text,
        ADD COLUMN note text;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE inventory.sales
        DROP COLUMN customer_phone,
        DROP COLUMN customer_tax_id,
        DROP COLUMN customer_address,
        DROP COLUMN payment_method,
        DROP COLUMN note;
    `);

    await queryRunner.query(`
      ALTER TABLE inventory.returns
        DROP COLUMN returner_name,
        DROP COLUMN actual_return_date,
        DROP COLUMN note;
    `);

    await queryRunner.query(`
      ALTER TABLE inventory.requisitions
        DROP COLUMN borrower_name,
        DROP COLUMN note;
    `);
  }
}
