import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v232 -- Inventory Requisition Expected Return
// Date"): adds `expectedReturnDate` to inventory.requisitions.
//
// Confirmed directly against database/schema_dump_52(with_data).sql
// that `inventory.requisitions` (the current, active requisition table
// this module uses) does NOT already carry this column -- unlike
// several other fields this session has repeatedly found already
// present out-of-band, this one is genuinely new. A column of the same
// name already exists, but only on the unrelated, superseded legacy
// table `stock_app.requisitions` (its own separate borrower/warehouse
// shape, `timestamp with time zone` typed) -- not touched here, and not
// the convention followed here either.
//
// Typed `date`, not `timestamp with time zone`: "expected return date"
// is a calendar date with no meaningful time-of-day, matching this
// project's own established convention for exactly this kind of field
// (assets.purchase_date, assets.warranty_expiry,
// tool_maintenance.scheduled_date/completed_date,
// compensation.effective_date, crm clients.next_follow_up_date -- all
// `date`, never `timestamptz`), not a new precision choice.
//
// Nullable, no default: "preserve existing behavior when the field is
// omitted or null" -- every existing requisition row, and every
// existing caller that never sends this field, is unaffected.
export class RequisitionExpectedReturnDate1796184000000 implements MigrationInterface {
  name = 'RequisitionExpectedReturnDate1796184000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE inventory.requisitions
        ADD COLUMN expected_return_date date;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE inventory.requisitions
        DROP COLUMN expected_return_date;
    `);
  }
}
