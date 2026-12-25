import { MigrationInterface, QueryRunner } from 'typeorm';

// Optional shipping method per external source group; shown on the quotation PDF as "Estimated Shipping Cost (Air Freight)".
// NULL means not specified (existing rows stay NULL).
export class QuotationGroupShippingMethod1796219000000 implements MigrationInterface {
  name = 'QuotationGroupShippingMethod1796219000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE sales.quotation_external_groups ADD COLUMN shipping_method text;

ALTER TABLE sales.quotation_external_groups
    ADD CONSTRAINT chk_quotation_external_groups_shipping_method
    CHECK (shipping_method IS NULL OR shipping_method IN ('air', 'sea', 'rail', 'road', 'courier'));
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
ALTER TABLE sales.quotation_external_groups DROP CONSTRAINT IF EXISTS chk_quotation_external_groups_shipping_method;
ALTER TABLE sales.quotation_external_groups DROP COLUMN IF EXISTS shipping_method;
`);
  }
}
