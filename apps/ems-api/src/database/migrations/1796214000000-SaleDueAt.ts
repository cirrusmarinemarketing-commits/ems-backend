import { MigrationInterface, QueryRunner } from 'typeorm';

// Stores the payment due date and time on inventory.sales next to credit_days (migration 1796213000000 already ran on localhost, so this is a separate migration).
// Old sales keep due_at NULL; the API falls back to created_at + credit_days for them.
export class SaleDueAt1796214000000 implements MigrationInterface {
  name = 'SaleDueAt1796214000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE inventory.sales ADD COLUMN due_at timestamptz;

CREATE FUNCTION inventory.sales_default_due_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.due_at IS NULL THEN
        NEW.due_at := ((NEW.created_at AT TIME ZONE 'Asia/Bangkok') + NEW.credit_days * interval '1 day') AT TIME ZONE 'Asia/Bangkok';
    ELSIF NEW.due_at < NEW.created_at THEN
        NEW.due_at := NEW.created_at;
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_sales_default_due_at
    BEFORE INSERT ON inventory.sales
    FOR EACH ROW EXECUTE FUNCTION inventory.sales_default_due_at();
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP TRIGGER IF EXISTS trg_sales_default_due_at ON inventory.sales;
DROP FUNCTION IF EXISTS inventory.sales_default_due_at();
ALTER TABLE inventory.sales DROP COLUMN IF EXISTS due_at;
`);
  }
}
