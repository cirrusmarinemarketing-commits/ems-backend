import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 3.2: "First establish a persistent and reliable relationship
// between scheduled jobs and work orders... if no reliable relationship
// exists, add a nullable work_order_id foreign key to the scheduled-job
// table."
//
// This round's audit (backend_ship_repair_audit.md, requirement 3.2)
// confirmed, by reading both entities directly, that NO such relationship
// exists today -- operations.scheduled_jobs has no work_order_id column,
// operations.work_orders has no scheduled_job_id column, and this
// codebase's own architecture document (DATABASE_V3.md:1153, :1170)
// explicitly documents the two as "confirmed distinct, unlinked concepts."
// This migration deliberately reverses that documented separation --
// authorized by this round's own task text ("resolve the outstanding
// architecture decisions... choose the design that fits the current
// architecture and document the reasoning"), not a silent contradiction of
// it. See backend_ship_repair_implementation.md §6 for the full reasoning
// and the explicit note that DATABASE_V3.md's above two lines are now
// superseded by this migration.
//
// Nullable (not every scheduled job belongs to a work order -- the
// existing client_id/project_id-only jobs, and any future non-work-order
// dispatch, must remain valid with this column simply NULL). ON DELETE SET
// NULL (not CASCADE): deleting a work order should not also delete its
// scheduled jobs -- a scheduled job is a real, independently-dispatched
// piece of customer-facing work, not a dependent child record the way
// procurement.supplier_bank_accounts is to its supplier.
export class ScheduledJobWorkOrderLink1796201000000 implements MigrationInterface {
  name = 'ScheduledJobWorkOrderLink1796201000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.scheduled_jobs
        ADD COLUMN work_order_id uuid NULL
          REFERENCES operations.work_orders(id) ON DELETE SET NULL;

      CREATE INDEX idx_scheduled_jobs_work_order_id
        ON operations.scheduled_jobs (work_order_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS operations.idx_scheduled_jobs_work_order_id;
      ALTER TABLE operations.scheduled_jobs DROP COLUMN IF EXISTS work_order_id;
    `);
  }
}
