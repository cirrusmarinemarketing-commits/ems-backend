// Migration (DATABASE_V3.md §34): full-database normalization audit.
//
// 1. Drops operations.scheduled_job_assignees. Proven dead by grep, matching
//    this project's own evidentiary bar (DATABASE_V3.md §20): it has zero
//    TypeORM entity, zero controller/service, zero API surface ever built
//    against it (confirmed in scheduling.service.ts's own comment and
//    create-scheduled-job.dto.ts's own comment -- "deliberately not
//    touched"). It was explicitly superseded by hr.work_assignments
//    (team_member_id + scheduled_job_id, added in §31), which is the live,
//    actively-used mechanism for this exact relationship. Two tables
//    representing the same "employee assigned to a scheduled job" fact is
//    exactly the "duplicated relationships" class of issue the normalization
//    task calls out -- with one side never wired up, this is a clean
//    removal, not a merge.
// 2. Adds hr.expense_claims.submitter_id. Every other "who did this"
//    snapshot in the schema (employee_name, technician_name, etc.) is paired
//    with a real employee_id/technician_id FK; hr.expense_claims.submitter_
//    name was the one exception -- free text with no identifying FK at all.
//    The expense-claims module currently has no write layer (find-only), so
//    this is a zero-risk schema completion, not a data migration.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class NormalizationPass1788491000000 implements MigrationInterface {
  name = 'NormalizationPass1788491000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS operations.scheduled_job_assignees;

      ALTER TABLE hr.expense_claims
        ADD COLUMN submitter_id uuid REFERENCES hr.team_members(id) ON DELETE SET NULL;
      CREATE INDEX idx_expense_claims_submitter_id ON hr.expense_claims (submitter_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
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
