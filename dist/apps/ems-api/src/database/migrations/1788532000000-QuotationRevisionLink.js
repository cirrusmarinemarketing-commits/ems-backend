"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuotationRevisionLink1788532000000 = void 0;
// claude_prompt.txt ("v186 -- Quotation Authorization & Editing Workflow
// Refactor"): the task requires preserving the relationship between a
// source quotation and a Revision created from it, and preserving Revision
// History/traceability -- but the live schema (confirmed by querying
// cirrus_db directly, not just a dump) has no column, FK, or separate
// table anywhere that can record "this quotation is a revision of that
// one". There is no existing Revision architecture to reuse, contrary to
// the task's own assumption. Per the task's own instruction ("if the
// existing schema cannot support the required Revision behavior, stop and
// report the exact limitation before implementing a schema change"), this
// was stopped and reported (progress_log_v2.md v186) before being written;
// the user explicitly approved this exact minimal column before this
// migration was created.
//
// Minimal and additive: one nullable, self-referencing FK column on
// sales.quotations. No existing row changes (every current row gets NULL,
// meaning "not a revision of anything", which is true for all of them).
// Nothing becomes NOT NULL, no existing column/index/constraint is
// touched, no data is migrated or rewritten. Fully reversible with a
// single DROP COLUMN (down(), below) as long as nothing has been inserted
// using it yet.
//
// ON DELETE SET NULL (not RESTRICT/CASCADE): this repo has no quotation
// hard-delete path reachable through sales.revise-gated flows, but
// QuotationController.remove() (sales.delete) still exists for other
// reasons -- deleting a source quotation must not be silently blocked by,
// or cascade into deleting, the revisions that point back to it. Losing
// the backlink on a deleted source is an acceptable, clearly-labeled edge
// case; corrupting or blocking unrelated data is not.
class QuotationRevisionLink1788532000000 {
    constructor() {
        this.name = 'QuotationRevisionLink1788532000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE sales.quotations
      ADD COLUMN revised_from_id uuid NULL
        REFERENCES sales.quotations(id) ON DELETE SET NULL;
    `);
        await queryRunner.query(`
      COMMENT ON COLUMN sales.quotations.revised_from_id IS
        'v186: the quotation this row is a Revision of, if any. NULL for every quotation that is not itself a Revision (including every row that existed before this column). Set once, at Revision-creation time, and never updated afterward.';
    `);
        // Lets "find every revision of quotation X" and "find every quotation
        // that is itself a revision" run as index lookups rather than full
        // table scans, without affecting any existing query plan (no existing
        // index touched).
        await queryRunner.query(`
      CREATE INDEX idx_quotations_revised_from_id
      ON sales.quotations (revised_from_id)
      WHERE revised_from_id IS NOT NULL;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`DROP INDEX IF EXISTS sales.idx_quotations_revised_from_id;`);
        await queryRunner.query(`ALTER TABLE sales.quotations DROP COLUMN IF EXISTS revised_from_id;`);
    }
}
exports.QuotationRevisionLink1788532000000 = QuotationRevisionLink1788532000000;
