// claude_prompt.txt ("Rework the Cirrus inventory system to the new
// design"): second of six migrations. Redesigns inventory.items in place
// to the new "part" master shape -- the table name and id column are kept
// exactly as-is (confirmed decision: do not rename to "parts"), since 8
// foreign keys in operations/procurement/sales already expect
// inventory.items(id) to exist, and 0 rows anywhere reference it yet (so
// no data migration is needed, only a column-shape change).
//
// Dropped (not in the new design's master-data field list, confirmed
// against claude_prompt.txt's exhaustive "Store: ..." / "Not stored in
// master: ..." lists): unit_cost (cost now lives per-lot), tax_rate,
// reorder_point, is_active, notes, item_type (+ its CHECK + index),
// tracking_type (+ its enum type, now unused).
//
// claude_prompt.txt ("Round 2"), Step 0: unit_id was dropped in Round 1
// without being ordered -- Unit is still an open decision, not a decision
// to remove the column. Restored here (not dropped), unchanged from v38.
//
// Renamed: part_name -> description, part_no -> part_code (+ new
// uppercase-only CHECK), unit_sell_price -> unit_price, barcode ->
// stock_code (+ UNIQUE, computed the same way the old barcode trigger
// already did -- see below).
//
// Added: return_policy (enum), image_path, updated_by (the old table only
// tracked created_by; the new design explicitly wants edit info "who" as
// well as "when", and updated_at already existed via the pre-existing
// core.set_updated_at() trigger).
//
// brand_id/category_id/company_id become NOT NULL (every part always has
// all three, since stock_code depends on all three being present).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class InventoryRedesignPartMaster1788535000000 implements MigrationInterface {
  name = 'InventoryRedesignPartMaster1788535000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- item_categories: drop the old function dependency on the column
    // this round is about to repurpose, then reseed ---
    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_items_set_barcode ON inventory.items;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.items_set_barcode();`);

    // --- items: drop columns/constraints not in the new design ---
    await queryRunner.query(`ALTER TABLE inventory.items DROP CONSTRAINT IF EXISTS chk_items_item_type;`);
    await queryRunner.query(`DROP INDEX IF EXISTS inventory.idx_inventory_items_item_type;`);
    await queryRunner.query(`DROP INDEX IF EXISTS inventory.idx_inventory_items_is_active;`);
    await queryRunner.query(`
      ALTER TABLE inventory.items
        DROP COLUMN IF EXISTS unit_cost,
        DROP COLUMN IF EXISTS tax_rate,
        DROP COLUMN IF EXISTS reorder_point,
        DROP COLUMN IF EXISTS is_active,
        DROP COLUMN IF EXISTS notes,
        DROP COLUMN IF EXISTS item_type,
        DROP COLUMN IF EXISTS tracking_type;
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.item_tracking_type;`);

    // --- items: rename columns to the new shape ---
    await queryRunner.query(`ALTER TABLE inventory.items RENAME COLUMN part_name TO description;`);
    await queryRunner.query(`ALTER TABLE inventory.items RENAME COLUMN part_no TO part_code;`);
    await queryRunner.query(`ALTER TABLE inventory.items RENAME COLUMN unit_sell_price TO unit_price;`);
    await queryRunner.query(`ALTER TABLE inventory.items RENAME COLUMN barcode TO stock_code;`);
    // idx_inventory_items_part_no is a partial UNIQUE INDEX, not a table
    // constraint (confirmed live: \d inventory.items showed it under
    // "Indexes", not "Check constraints"/"Foreign-key constraints") --
    // ALTER INDEX, not ALTER TABLE ... RENAME CONSTRAINT.
    await queryRunner.query(`ALTER INDEX inventory.idx_inventory_items_part_no RENAME TO idx_inventory_items_part_code;`);

    // --- items: new columns ---
    await queryRunner.query(`
      CREATE TYPE inventory.return_policy AS ENUM ('full', 'partial', 'none');
    `);
    await queryRunner.query(`
      ALTER TABLE inventory.items
        ADD COLUMN return_policy inventory.return_policy,
        ADD COLUMN image_path text,
        ADD COLUMN updated_by uuid REFERENCES core.users(id);
    `);

    // --- items: tighten nullability now that every part always has all
    // three (needed for stock_code, and for the master-data spec itself) ---
    await queryRunner.query(`
      ALTER TABLE inventory.items
        ALTER COLUMN part_code SET NOT NULL,
        ALTER COLUMN description SET NOT NULL,
        ALTER COLUMN brand_id SET NOT NULL,
        ALTER COLUMN category_id SET NOT NULL,
        ALTER COLUMN company_id SET NOT NULL,
        ALTER COLUMN return_policy SET NOT NULL;
    `);

    // company_id/category_id previously had ON DELETE SET NULL, which
    // would silently null out a now-NOT-NULL column -- tighten to RESTRICT
    // so a referenced company/category can never be deleted out from under
    // a part instead.
    await queryRunner.query(`ALTER TABLE inventory.items DROP CONSTRAINT IF EXISTS items_company_id_fkey;`);
    await queryRunner.query(`
      ALTER TABLE inventory.items
        ADD CONSTRAINT items_company_id_fkey FOREIGN KEY (company_id) REFERENCES inventory.companies(id) ON DELETE RESTRICT;
    `);
    await queryRunner.query(`ALTER TABLE inventory.items DROP CONSTRAINT IF EXISTS items_category_id_fkey;`);
    await queryRunner.query(`
      ALTER TABLE inventory.items
        ADD CONSTRAINT items_category_id_fkey FOREIGN KEY (category_id) REFERENCES inventory.item_categories(id) ON DELETE RESTRICT;
    `);

    // --- part_code: uppercase-normalize on write, then validate. The
    // backend validates and uppercases too (claude_prompt.txt: "Lowercase
    // is converted to uppercase automatically, and the backend validates
    // again") -- this is defense-in-depth, matching this schema's existing
    // style of enforcing invariants at the trigger/constraint level too,
    // not just in the API. ---
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.items_normalize_part_code()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        NEW.part_code := UPPER(NEW.part_code);
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_items_normalize_part_code
      BEFORE INSERT OR UPDATE ON inventory.items
      FOR EACH ROW EXECUTE FUNCTION inventory.items_normalize_part_code();
    `);
    await queryRunner.query(`
      ALTER TABLE inventory.items
        ADD CONSTRAINT chk_items_part_code_format CHECK (part_code ~ '^[A-Z0-9]+$');
    `);

    // --- stock_code: same formula the old barcode trigger already used
    // (brand abbreviation + category code + company letter + last 5 chars
    // of part_code) -- confirmed against inventory.items_set_barcode()'s
    // live definition before dropping it above. Must run AFTER the
    // part_code normalization trigger above, so it reads the already-
    // uppercased value -- trigger execution order for same-timing triggers
    // follows name order, hence the "trg_items_normalize_part_code" (n)
    // vs "trg_items_set_stock_code" (s) naming; confirmed by testing on
    // the scratch database (see inventory_new.md).
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.items_set_stock_code()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_brand_abbr     text;
        v_category_code  text;
        v_company_letter text;
      BEGIN
        SELECT abbreviation INTO v_brand_abbr FROM inventory.brands WHERE id = NEW.brand_id;
        SELECT code INTO v_category_code FROM inventory.item_categories WHERE id = NEW.category_id;
        SELECT barcode_letter INTO v_company_letter FROM inventory.companies WHERE id = NEW.company_id;

        IF v_brand_abbr IS NULL OR v_category_code IS NULL OR v_company_letter IS NULL THEN
          RAISE EXCEPTION 'Cannot compute stock_code: brand, category and company must all resolve to a code/abbreviation/letter';
        END IF;

        NEW.stock_code := UPPER(v_brand_abbr) || v_category_code || UPPER(v_company_letter) || RIGHT(NEW.part_code, 5);
        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_items_set_stock_code
      BEFORE INSERT OR UPDATE ON inventory.items
      FOR EACH ROW EXECUTE FUNCTION inventory.items_set_stock_code();
    `);
    await queryRunner.query(`
      ALTER TABLE inventory.items
        ALTER COLUMN stock_code SET NOT NULL,
        ADD CONSTRAINT uq_items_stock_code UNIQUE (stock_code);
    `);

    // --- item_categories: reseed per claude_prompt.txt's reference table.
    // 0 rows anywhere reference the 12 existing rows (items has 0 rows),
    // so this is a clean replace, not a destructive data loss -- see
    // inventory_new.md for the full row-by-row mismatch this round found
    // (8 of the 12 existing rows don't match the new code scheme at all,
    // including one literally named "Demo - Fictional (Project Hail
    // Mary)"). Adds `abbreviation` (not present before); repurposes `name`
    // to hold the long description text (the always-blank `description`
    // column is dropped -- see the Round 2 note below on where the
    // description text actually ends up).
    //
    // claude_prompt.txt ("Round 2"), Step 0: parent_id was dropped in
    // Round 1 without being ordered. Restored here (not dropped),
    // unchanged from v38. ---
    await queryRunner.query(`DELETE FROM inventory.item_categories;`);
    await queryRunner.query(`ALTER TABLE inventory.item_categories DROP COLUMN IF EXISTS description;`);
    await queryRunner.query(`ALTER TABLE inventory.item_categories ADD COLUMN abbreviation text;`);
    // code already has a UNIQUE constraint (uq_item_categories_code,
    // confirmed live) -- only tightening it to NOT NULL is needed here.
    await queryRunner.query(`ALTER TABLE inventory.item_categories ALTER COLUMN code SET NOT NULL;`);
    await queryRunner.query(`
      ALTER TABLE inventory.item_categories
        ALTER COLUMN abbreviation SET NOT NULL,
        ADD CONSTRAINT uq_item_categories_abbreviation UNIQUE (abbreviation);
    `);
    await queryRunner.query(`
      INSERT INTO inventory.item_categories (id, code, abbreviation, name) VALUES
        (gen_random_uuid(), '00', 'Other', 'Other'),
        (gen_random_uuid(), '01', 'Elec', 'Electrical & Electronic Systems'),
        (gen_random_uuid(), '02', 'Gen', 'Generator Systems'),
        (gen_random_uuid(), '03', 'WM', 'Water Maker Desalination Systems'),
        (gen_random_uuid(), '04', 'Plum', 'Plumbing Systems'),
        (gen_random_uuid(), '05', 'Cool', 'Cooling Systems'),
        (gen_random_uuid(), '06', 'TBA', 'Cleaning'),
        (gen_random_uuid(), '07', 'Eng', 'Engine Room, Pumps & Auxiliary'),
        (gen_random_uuid(), '08', 'Tool', 'Tool & Equipment'),
        (gen_random_uuid(), '09', 'Cons', 'Comsumables');
    `);

    // --- brands: seed per claude_prompt.txt's reference list. 0 existing
    // rows, so a clean insert. ---
    await queryRunner.query(`
      INSERT INTO inventory.brands (id, name, abbreviation) VALUES
        (gen_random_uuid(), 'Dometic', 'DOM'),
        (gen_random_uuid(), 'Climma', 'CLI'),
        (gen_random_uuid(), 'Vitrifrigo', 'VTR'),
        (gen_random_uuid(), 'Sea-fire', 'SEF'),
        (gen_random_uuid(), 'Fischer Panda', 'FSP'),
        (gen_random_uuid(), 'Idromar', 'IDM'),
        (gen_random_uuid(), 'Marco', 'MRC'),
        (gen_random_uuid(), 'Whisper power', 'WSP'),
        (gen_random_uuid(), 'Gianneschi', 'GNC'),
        (gen_random_uuid(), 'Frigoboat', 'FRG'),
        (gen_random_uuid(), 'Guidi', 'GID'),
        (gen_random_uuid(), 'GROCO', 'GRC'),
        (gen_random_uuid(), 'Vimar', 'VIM'),
        (gen_random_uuid(), 'imtra', 'IMT'),
        (gen_random_uuid(), 'Maretron', 'MRT'),
        (gen_random_uuid(), 'Tecnicomar', 'TCN'),
        (gen_random_uuid(), 'FCI', 'FCI'),
        (gen_random_uuid(), 'Applied Membranes', 'APM'),
        (gen_random_uuid(), 'Trident', 'TRD'),
        (gen_random_uuid(), 'Blue Marine', 'BLM'),
        (gen_random_uuid(), 'Trudesign', 'TDS');
    `);
  }

  public async down(): Promise<void> {
    // Not reversible: the dropped columns' data (already 0 rows) and the
    // old item_categories rows (including the fictional demo row this
    // round found) are not worth resurrecting automatically. Roll back by
    // restoring schema_dump_38(with_data).sql's definitions if the whole
    // redesign needs to be undone.
  }
}
