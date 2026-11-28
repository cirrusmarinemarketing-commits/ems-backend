"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.QuotationVessel1788545000000 = void 0;
// claude_prompt.txt ("Link Quotations to Vessel + Project-of-that-Vessel"):
// a quotation now records both which Vessel it belongs to AND which
// Project of that Vessel (project_id is untouched -- kept exactly as is,
// including its pre-existing duplicate FK, per the task's own explicit
// instruction not to touch it). This migration only adds the Vessel side.
//
// Minimal and additive: one nullable FK column on sales.quotations.
// Existing rows are not backfilled (per the task's own decision -- "the
// user will clear it"), so every current row gets NULL, meaning "no
// vessel recorded yet".
//
// ON DELETE RESTRICT, not SET NULL: the task's own instruction is to match
// how projects.projects.vessel_id is defined, which is RESTRICT (see
// 1788542000000-ProjectVessels.ts) -- deleting a vessel that any quotation
// still points to must fail cleanly rather than silently detaching it.
// This is a deliberate difference from project_id's own FK on this same
// table (ON DELETE SET NULL) -- not an inconsistency to fix, just following
// the task's explicit instruction for this one column.
//
// No index: sales.quotations.project_id itself has no index (confirmed
// against the live schema and against database/schema_dump_42(with_data)
// .sql -- only client_id, number, status, accepted_at and revised_from_id
// are indexed). Per the task's own rule ("add an index on the new column
// only if the table already indexes project_id"), vessel_id gets none
// either, to follow that existing pattern rather than invent a new one.
//
// Fully reversible with a single DROP COLUMN (down(), below) as long as
// nothing has been inserted using it yet -- same reversibility note as
// 1788532000000-QuotationRevisionLink.ts's own column addition.
class QuotationVessel1788545000000 {
    constructor() {
        this.name = 'QuotationVessel1788545000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE sales.quotations
      ADD COLUMN vessel_id uuid NULL
        REFERENCES projects.vessels(id) ON DELETE RESTRICT;
    `);
        await queryRunner.query(`
      COMMENT ON COLUMN sales.quotations.vessel_id IS
        'Which Vessel this quotation belongs to. NULL for every quotation that existed before this column (not backfilled, per explicit instruction). Set alongside project_id, which the service layer validates belongs to this same vessel.';
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE sales.quotations DROP COLUMN IF EXISTS vessel_id;`);
    }
}
exports.QuotationVessel1788545000000 = QuotationVessel1788545000000;
