import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Implement Supplier Create and Update APIs"): the two
// new tables this task names, taken verbatim from the task's own
// 20261215_supplier_schema.sql (sanity-checked against a disposable
// scratch database before this file was written -- see that round's own
// Final Report). supplier_bank_accounts: multiple bank accounts per
// supplier, ON DELETE CASCADE so deleting a supplier never orphans its
// bank accounts. supplier_brands: the supplier<->inventory.brands
// many-to-many link, ON DELETE CASCADE on both sides, with a
// UNIQUE(supplier_id, brand_id) pair so the same brand can never be linked
// twice to the same supplier.
//
// claude_prompt.txt ("Reconcile SupplierBankAccountsAndBrands Migration"):
// this file's original `up()` was a plain, unconditional CREATE TABLE --
// confirmed to fail outright against an environment where both tables
// already exist (procurement.supplier_bank_accounts/supplier_brands,
// zero rows, neither tracked in schema_migrations -- the exact, confirmed
// state this task's own text hands over; per that task's explicit
// "do not connect to cirrus_db" restriction, that confirmed state is
// trusted as given, not independently re-verified against the live
// database this round). Every column/default/nullability/FK-target/
// unique-constraint-name/index-name this task's own "Confirmed Existing
// Database State" section lists matches this migration's own original
// intended structure exactly, name for name -- there is no structural
// mismatch to resolve here (unlike, say, 1796201000000-
// ScheduledJobWorkOrderLink's own reconciliation, which found a real
// FK-behavior/index-name mismatch to fix). The only problem is
// unconditional DDL against objects that may already exist.
//
// Rewritten below so `up()` works correctly in BOTH scenarios this task
// asks for: (a) a fresh database with neither table at all (every
// statement creates fresh, exactly as the original did), and (b) the
// confirmed-existing scenario (every statement is a safe no-op against
// what's already there, never erroring, never duplicating a constraint or
// index). `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS`
// handle the table/index cases natively; Postgres has no `ADD CONSTRAINT
// IF NOT EXISTS`, so each FK and the UNIQUE constraint are added inside a
// `DO` block that checks pg_constraint first. The FK checks match on
// (schema, table, column) via pg_attribute/conkey -- not by a specific
// pre-existing constraint name -- because this task's own confirmed state
// says only that "foreign keys to the expected supplier and brand tables"
// already exist, without naming them; matching by column is the only
// check that's correct regardless of what those pre-existing constraints
// happen to be named.
export class SupplierBankAccountsAndBrands1796199000000 implements MigrationInterface {
  name = 'SupplierBankAccountsAndBrands1796199000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS procurement.supplier_bank_accounts (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          supplier_id uuid NOT NULL,
          bank_name text,
          bank_account_name text NOT NULL,
          bank_account_number text NOT NULL,
          created_at timestamp with time zone NOT NULL DEFAULT now(),
          updated_at timestamp with time zone NOT NULL DEFAULT now()
      );

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE c.contype = 'f'
            AND n.nspname = 'procurement'
            AND t.relname = 'supplier_bank_accounts'
            AND c.conkey = ARRAY[(
              SELECT attnum FROM pg_attribute
              WHERE attrelid = t.oid AND attname = 'supplier_id'
            )]
        ) THEN
          ALTER TABLE procurement.supplier_bank_accounts
            ADD CONSTRAINT supplier_bank_accounts_supplier_id_fkey
            FOREIGN KEY (supplier_id)
            REFERENCES procurement.suppliers(id)
            ON DELETE CASCADE;
        END IF;
      END $$;

      CREATE INDEX IF NOT EXISTS idx_supplier_bank_accounts_supplier_id
          ON procurement.supplier_bank_accounts (supplier_id);

      CREATE TABLE IF NOT EXISTS procurement.supplier_brands (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          supplier_id uuid NOT NULL,
          brand_id uuid NOT NULL,
          created_at timestamp with time zone NOT NULL DEFAULT now()
      );

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE c.contype = 'f'
            AND n.nspname = 'procurement'
            AND t.relname = 'supplier_brands'
            AND c.conkey = ARRAY[(
              SELECT attnum FROM pg_attribute
              WHERE attrelid = t.oid AND attname = 'supplier_id'
            )]
        ) THEN
          ALTER TABLE procurement.supplier_brands
            ADD CONSTRAINT supplier_brands_supplier_id_fkey
            FOREIGN KEY (supplier_id)
            REFERENCES procurement.suppliers(id)
            ON DELETE CASCADE;
        END IF;
      END $$;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint c
          JOIN pg_class t ON t.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          WHERE c.contype = 'f'
            AND n.nspname = 'procurement'
            AND t.relname = 'supplier_brands'
            AND c.conkey = ARRAY[(
              SELECT attnum FROM pg_attribute
              WHERE attrelid = t.oid AND attname = 'brand_id'
            )]
        ) THEN
          ALTER TABLE procurement.supplier_brands
            ADD CONSTRAINT supplier_brands_brand_id_fkey
            FOREIGN KEY (brand_id)
            REFERENCES inventory.brands(id)
            ON DELETE CASCADE;
        END IF;
      END $$;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'uq_supplier_brands_supplier_brand'
        ) THEN
          ALTER TABLE procurement.supplier_brands
            ADD CONSTRAINT uq_supplier_brands_supplier_brand
            UNIQUE (supplier_id, brand_id);
        END IF;
      END $$;

      CREATE INDEX IF NOT EXISTS idx_supplier_brands_brand_id
          ON procurement.supplier_brands (brand_id);
    `);
  }

  // claude_prompt.txt ("Reconcile SupplierBankAccountsAndBrands
  // Migration"): kept as a full, unconditional DROP TABLE (the original
  // design), not rewritten into an "intentionally irreversible" stub the
  // way 1788527000000-FormalizeEmployeesAndDeviceScansSource.ts's own
  // down() handles a structurally similar "found pre-existing" situation.
  // That precedent refuses to revert specifically because it could not
  // rule out destroying real, already-populated employee/attendance data
  // it never touched. This task's own confirmed state is different in the
  // one fact that actually matters for that risk: "both tables currently
  // contain zero rows." Dropping an empty table destroys no data either
  // way, so the normal, symmetric reversal (this migration conceptually
  // owns the full intended definition of both tables, matching them
  // column-for-column, name-for-name, per this file's own class comment
  // above) is safe here where it would not have been there. DROP TABLE
  // also drops every constraint/index that lives on it automatically, so
  // this remains correct regardless of whether `up()` found them already
  // present or had to add them itself in a given run -- nothing extra is
  // needed to "account for" that per-run difference on the way back down.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS procurement.supplier_brands;
      DROP TABLE IF EXISTS procurement.supplier_bank_accounts;
    `);
  }
}
