"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NormalizationPass1788491000000 = void 0;
class NormalizationPass1788491000000 {
    constructor() {
        this.name = 'NormalizationPass1788491000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      DROP TABLE IF EXISTS operations.scheduled_job_assignees;

      ALTER TABLE hr.expense_claims
        ADD COLUMN submitter_id uuid REFERENCES hr.team_members(id) ON DELETE SET NULL;
      CREATE INDEX idx_expense_claims_submitter_id ON hr.expense_claims (submitter_id);
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DROP INDEX IF EXISTS hr.idx_expense_claims_submitter_id;
      ALTER TABLE hr.expense_claims
        DROP COLUMN IF EXISTS submitter_id;

      CREATE TABLE operations.scheduled_job_assignees (
        scheduled_job_id  uuid NOT NULL REFERENCES operations.scheduled_jobs(id) ON DELETE CASCADE,
        team_member_id    uuid NOT NULL REFERENCES hr.team_members(id) ON DELETE CASCADE,
        created_at        timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (scheduled_job_id, team_member_id)
      );
    `);
    }
}
exports.NormalizationPass1788491000000 = NormalizationPass1788491000000;
