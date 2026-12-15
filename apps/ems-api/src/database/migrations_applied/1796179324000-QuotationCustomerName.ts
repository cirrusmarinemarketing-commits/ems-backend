import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Persists the customer name entered on a quotation independently from an
 * optional CRM client relation. Existing rows are deliberately not backfilled.
 */
export class QuotationCustomerName1796179324000 implements MigrationInterface {
  name = 'QuotationCustomerName1796179324000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE sales.quotations ADD COLUMN customer_name text NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE sales.quotations DROP COLUMN customer_name',
    );
  }
}
