import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 1: a work order must support multiple quotations, and one
// quotation must be associable with multiple work orders -- a plain M:N
// junction table, same shape as the most recent precedent in this exact
// codebase for a pure link table with no data of its own,
// 1796199000000-SupplierBankAccountsAndBrands.ts's own
// procurement.supplier_brands (id, two FK columns both ON DELETE CASCADE,
// created_at, a UNIQUE pair constraint, one extra index on the
// less-covered side of the pair). sales.quotations.id (confirmed by
// reading quotation.entity.ts directly) is the actual quotation primary
// key used here, not assumed from the task's generic wording.
//
// Data migration (requirement 7/8 -- "if quotation references are
// currently encoded in work_orders.notes using [QT:...], migrate valid
// references into the junction table where possible, preserving unrelated
// notes and existing work-order information"): a prior audit round
// (backend_ship_repair_audit.md, requirement 1) confirmed, by a
// repository-wide grep, that ZERO occurrences of a `[QT:...]` tag exist
// anywhere in this codebase's code OR in the live data read at that time.
// This migration still implements the extraction defensively (in case live
// data has drifted since that audit) rather than skipping it outright:
// it READS work_orders.notes with a regex, and for every `[QT:<uuid>]`
// match whose uuid is an EXISTING sales.quotations.id, inserts the
// corresponding row into the new junction table -- notes itself is never
// written to, so "preserve unrelated notes and existing work-order
// information" holds unconditionally regardless of how many (if any)
// matches are found.
export class WorkOrderQuotations1796200000000 implements MigrationInterface {
  name = 'WorkOrderQuotations1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE operations.work_order_quotations (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          work_order_id uuid NOT NULL,
          quotation_id uuid NOT NULL,
          created_at timestamp with time zone NOT NULL DEFAULT now(),
          CONSTRAINT work_order_quotations_work_order_id_fkey
              FOREIGN KEY (work_order_id)
              REFERENCES operations.work_orders(id)
              ON DELETE CASCADE,
          CONSTRAINT work_order_quotations_quotation_id_fkey
              FOREIGN KEY (quotation_id)
              REFERENCES sales.quotations(id)
              ON DELETE CASCADE,
          CONSTRAINT uq_work_order_quotations_pair
              UNIQUE (work_order_id, quotation_id)
      );

      CREATE INDEX idx_work_order_quotations_quotation_id
          ON operations.work_order_quotations (quotation_id);
    `);

    // Best-effort data migration -- see class comment. Matches a `[QT:` tag
    // followed by a well-formed uuid (any version, matching this
    // codebase's own IsUuidLike shape, not the stricter RFC4122-only regex)
    // and a closing `]`. Only inserts when the extracted id is an actual,
    // existing quotation -- a malformed or stale tag is silently skipped,
    // never an error, and notes is never modified either way.
    await queryRunner.query(`
      INSERT INTO operations.work_order_quotations (work_order_id, quotation_id)
      SELECT wo.id, (m.match)[1]::uuid
      FROM operations.work_orders wo,
           LATERAL regexp_matches(
             wo.notes,
             '\\[QT:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\\]',
             'g'
           ) AS m(match)
      JOIN sales.quotations q ON q.id = (m.match)[1]::uuid
      WHERE wo.notes IS NOT NULL
      ON CONFLICT (work_order_id, quotation_id) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS operations.work_order_quotations;
    `);
  }
}
