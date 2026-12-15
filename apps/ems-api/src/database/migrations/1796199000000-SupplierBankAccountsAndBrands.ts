import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Implement Supplier Create and Update APIs"): the two
// new tables this task names, taken verbatim from the task's own
// 20261215_supplier_schema.sql (sanity-checked against a disposable
// scratch database before this file was written -- see the Final Report).
// supplier_bank_accounts: multiple bank accounts per supplier, ON DELETE
// CASCADE so deleting a supplier never orphans its bank accounts.
// supplier_brands: the supplier<->inventory.brands many-to-many link,
// ON DELETE CASCADE on both sides, with a UNIQUE(supplier_id, brand_id)
// pair so the same brand can never be linked twice to the same supplier.
export class SupplierBankAccountsAndBrands1796199000000 implements MigrationInterface {
  name = 'SupplierBankAccountsAndBrands1796199000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE procurement.supplier_bank_accounts (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          supplier_id uuid NOT NULL,
          bank_name text,
          bank_account_name text NOT NULL,
          bank_account_number text NOT NULL,
          created_at timestamp with time zone NOT NULL DEFAULT now(),
          updated_at timestamp with time zone NOT NULL DEFAULT now(),
          CONSTRAINT supplier_bank_accounts_supplier_id_fkey
              FOREIGN KEY (supplier_id)
              REFERENCES procurement.suppliers(id)
              ON DELETE CASCADE
      );

      CREATE INDEX idx_supplier_bank_accounts_supplier_id
          ON procurement.supplier_bank_accounts (supplier_id);

      CREATE TABLE procurement.supplier_brands (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          supplier_id uuid NOT NULL,
          brand_id uuid NOT NULL,
          created_at timestamp with time zone NOT NULL DEFAULT now(),
          CONSTRAINT supplier_brands_supplier_id_fkey
              FOREIGN KEY (supplier_id)
              REFERENCES procurement.suppliers(id)
              ON DELETE CASCADE,
          CONSTRAINT supplier_brands_brand_id_fkey
              FOREIGN KEY (brand_id)
              REFERENCES inventory.brands(id)
              ON DELETE CASCADE,
          CONSTRAINT uq_supplier_brands_supplier_brand
              UNIQUE (supplier_id, brand_id)
      );

      CREATE INDEX idx_supplier_brands_brand_id
          ON procurement.supplier_brands (brand_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS procurement.supplier_brands;
      DROP TABLE IF EXISTS procurement.supplier_bank_accounts;
    `);
  }
}
