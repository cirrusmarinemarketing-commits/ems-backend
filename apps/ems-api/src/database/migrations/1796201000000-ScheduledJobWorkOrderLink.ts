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
// claude_prompt.txt ("Reconcile 1796201000000-ScheduledJobWorkOrderLink
// with the existing database schema"): this migration's own ADD COLUMN
// shape above turned out not to match what is actually already live on
// cirrus_db -- confirmed by a direct, read-only inspection of
// information_schema/pg_constraint/pg_indexes before making this edit
// (never executed against it, only queried): the column
// `operations.scheduled_jobs.work_order_id` (uuid, nullable) and its FK
// already exist, but the FK -- `scheduled_jobs_work_order_id_fkey` -- is
// currently `ON DELETE CASCADE`, not the `ON DELETE SET NULL` this file's
// own reasoning above calls for, and the index is currently named
// `idx_scheduled_jobs_work_order`, not `idx_scheduled_jobs_work_order_id`.
// Rewritten below to RECONCILE with that reality: `up()` no longer adds
// the column at all (it is preserved exactly as-is, including every
// existing row's own work_order_id value -- a metadata-only DROP/ADD
// CONSTRAINT and an index RENAME touch no data whatsoever), and instead
// only replaces the FK's ON DELETE behavior and renames the index, both
// by name, matching the exact names already live. `down()` restores
// exactly the prior FK behavior (CASCADE) and index name
// (idx_scheduled_jobs_work_order) -- it no longer drops the column either,
// for the same "preserve what was already there before this migration"
// reason, since the column's own existence was never this migration's to
// own in the first place.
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
        DROP CONSTRAINT IF EXISTS scheduled_jobs_work_order_id_fkey;

      ALTER TABLE operations.scheduled_jobs
        ADD CONSTRAINT scheduled_jobs_work_order_id_fkey
          FOREIGN KEY (work_order_id)
          REFERENCES operations.work_orders(id)
          ON DELETE SET NULL;

      ALTER INDEX IF EXISTS operations.idx_scheduled_jobs_work_order
        RENAME TO idx_scheduled_jobs_work_order_id;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.scheduled_jobs
        DROP CONSTRAINT IF EXISTS scheduled_jobs_work_order_id_fkey;

      ALTER TABLE operations.scheduled_jobs
        ADD CONSTRAINT scheduled_jobs_work_order_id_fkey
          FOREIGN KEY (work_order_id)
          REFERENCES operations.work_orders(id)
          ON DELETE CASCADE;

      ALTER INDEX IF EXISTS operations.idx_scheduled_jobs_work_order_id
        RENAME TO idx_scheduled_jobs_work_order;
    `);
  }
}
