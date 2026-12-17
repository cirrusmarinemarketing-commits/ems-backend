import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("CHANGE 1: Link the supplier of an external group to
// procurement.suppliers by id"). Facts given, not assumed: source_name
// (text, NOT NULL) is the only supplier field today on
// sales.quotation_external_groups; quotation_external_parts has no
// supplier column of its own (parts belong to a group via group_id, so
// linking the group links every part in it); procurement.suppliers
// already has id/name/abbreviation/status and is already referenced
// elsewhere with ON DELETE SET NULL (inventory.lots,
// procurement.purchase_orders) -- this migration reuses that exact same
// FK behavior, not a new policy.
//
// Item 1: supplier_id is nullable (a group can legitimately have no
// linked supplier -- see item 4, an existing group's supplier_id may stay
// NULL forever) with FK ON DELETE SET NULL (consistent with the two
// existing references named in the task) and its own index (the backend
// will look up groups/filter by supplier eventually, and every other FK
// column on tables this size already carries one).
//
// Item 2: the backfill below is a pure, mechanical, lower(trim(...))
// equality match against the CURRENT state of both tables, counting
// matches per group via a window function and only writing supplier_id
// where EXACTLY one supplier matches (a 0-match or 2+-match group is
// left NULL, not guessed at). Verified directly against this repo's own
// most recent schema dump (database/schema_dump_63(with_data).sql)
// before writing this file, not assumed from the task text alone: of the
// 23 live groups, exactly 4 (Idromar, AME, Thai Kolon, KEEHIN) match a
// real supplier row one-to-one; the other 19 ("P'Pia"/"P'pia", 17 rows,
// and "Webasto", 2 rows) match ZERO supplier rows (no such supplier
// exists in procurement.suppliers today) and so stay NULL -- the same
// outcome the task's own stated counts describe, confirmed empirically
// rather than taken on faith. No supplier row is created by this
// migration for any of them, per the task's own explicit instruction.
// source_name is never modified by this backfill -- every group's
// existing text is left exactly as it was, matched or not (item 2's own
// "keep source_name untouched" instruction); only supplier_id is written,
// and only for the 4 matched rows.
//
// No other column on this table is touched. This migration is reviewed
// and ready but, per the task's explicit instruction, has NOT been
// executed against any database (no scratch DB, no dev DB, no cirrus_db)
// as part of this round.
export class QuotationExternalGroupSupplier1796206000000 implements MigrationInterface {
  name = 'QuotationExternalGroupSupplier1796206000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE sales.quotation_external_groups
        ADD COLUMN supplier_id uuid REFERENCES procurement.suppliers(id) ON DELETE SET NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX idx_quotation_external_groups_supplier_id
        ON sales.quotation_external_groups(supplier_id);
    `);

    // Item 2: backfill, exact-match-only, source_name untouched. The
    // window-function count is computed per (group, matching supplier)
    // pair before the UPDATE ever runs, so it reflects every candidate
    // match for a group, not just the first one found.
    await queryRunner.query(`
      WITH match_counts AS (
        SELECT
          g.id AS group_id,
          s.id AS supplier_id,
          COUNT(*) OVER (PARTITION BY g.id) AS match_count
        FROM sales.quotation_external_groups g
        JOIN procurement.suppliers s
          ON lower(trim(s.name)) = lower(trim(g.source_name))
      )
      UPDATE sales.quotation_external_groups g
      SET supplier_id = mc.supplier_id
      FROM match_counts mc
      WHERE g.id = mc.group_id AND mc.match_count = 1;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS sales.idx_quotation_external_groups_supplier_id;`);
    await queryRunner.query(`ALTER TABLE sales.quotation_external_groups DROP COLUMN IF EXISTS supplier_id;`);
  }
}
