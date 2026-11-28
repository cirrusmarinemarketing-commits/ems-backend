// Migration (DATABASE_V3.md §37): Project -> Work Order -> Schedule
// workflow. A Work Order now belongs to exactly one Project (project_id
// NOT NULL, FK changed SET NULL -> RESTRICT) and owns its own planned time
// window: scheduled_date is RENAMED to schedule_start (the same fact, not a
// new one) and a new schedule_end is added, both NOT NULL. New billable
// boolean, new CHECK constraints, and a new trigger enforcing
// schedule_start >= the Work Order's own Project's start_date (a
// cross-table rule no CHECK constraint can express).
//
// operations.scheduled_jobs is untouched by this migration -- confirmed by
// audit to remain a genuinely distinct, standalone customer-dispatch
// concept, not redesigned into "the Work Order's schedule."
//
// Data safety: confirmed against the real cirrus_db before writing this
// migration -- zero work_orders rows with a NULL project_id, and the one
// existing row's scheduled_date already satisfies the new
// schedule_start >= Project.start_date rule, so no row requires a
// judgment-call backfill. schedule_end backfills to the Work Order's
// Project's due_date (falling back to schedule_start if the Project has no
// due_date) -- the exact same default a newly-created Work Order gets.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkOrderProjectSchedule1788493000000 implements MigrationInterface {
  name = 'WorkOrderProjectSchedule1788493000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.work_orders RENAME COLUMN scheduled_date TO schedule_start;
      ALTER TABLE operations.work_orders
        ADD COLUMN schedule_end date,
        ADD COLUMN billable boolean;

      UPDATE operations.work_orders wo
      SET schedule_end = COALESCE(
        (SELECT p.due_date FROM projects.projects p WHERE p.id = wo.project_id),
        wo.schedule_start
      )
      WHERE schedule_end IS NULL;

      UPDATE operations.work_orders SET billable = false WHERE billable IS NULL;

      ALTER TABLE operations.work_orders
        ALTER COLUMN schedule_start SET NOT NULL,
        ALTER COLUMN schedule_end SET NOT NULL,
        ALTER COLUMN billable SET NOT NULL,
        ALTER COLUMN billable SET DEFAULT false,
        ALTER COLUMN project_id SET NOT NULL;

      ALTER TABLE operations.work_orders
        DROP CONSTRAINT chk_work_orders_completed_after_scheduled;
      ALTER TABLE operations.work_orders
        ADD CONSTRAINT chk_work_orders_schedule_end_after_start CHECK (schedule_end >= schedule_start),
        ADD CONSTRAINT chk_work_orders_completed_after_schedule_start CHECK (completed_date IS NULL OR completed_date >= schedule_start);

      ALTER TABLE operations.work_orders DROP CONSTRAINT fk_work_orders_project;
      ALTER TABLE operations.work_orders
        ADD CONSTRAINT fk_work_orders_project FOREIGN KEY (project_id) REFERENCES projects.projects(id) ON DELETE RESTRICT;

      CREATE OR REPLACE FUNCTION operations.guard_work_order_schedule() RETURNS trigger AS $BODY$
      DECLARE
        v_project_start date;
      BEGIN
        SELECT start_date INTO v_project_start FROM projects.projects WHERE id = NEW.project_id;
        IF v_project_start IS NOT NULL AND NEW.schedule_start < v_project_start THEN
          RAISE EXCEPTION 'Work Order schedule_start (%) cannot be earlier than its Project''s start_date (%)', NEW.schedule_start, v_project_start;
        END IF;
        RETURN NEW;
      END; $BODY$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_work_orders_guard_schedule
        BEFORE INSERT OR UPDATE ON operations.work_orders
        FOR EACH ROW EXECUTE FUNCTION operations.guard_work_order_schedule();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_work_orders_guard_schedule ON operations.work_orders;
      DROP FUNCTION IF EXISTS operations.guard_work_order_schedule();

      ALTER TABLE operations.work_orders DROP CONSTRAINT IF EXISTS fk_work_orders_project;
      ALTER TABLE operations.work_orders
        ADD CONSTRAINT fk_work_orders_project FOREIGN KEY (project_id) REFERENCES projects.projects(id) ON DELETE SET NULL;

      ALTER TABLE operations.work_orders
        DROP CONSTRAINT IF EXISTS chk_work_orders_completed_after_schedule_start,
        DROP CONSTRAINT IF EXISTS chk_work_orders_schedule_end_after_start;
      ALTER TABLE operations.work_orders
        ADD CONSTRAINT chk_work_orders_completed_after_scheduled CHECK (completed_date IS NULL OR schedule_start IS NULL OR completed_date >= schedule_start);

      ALTER TABLE operations.work_orders
        ALTER COLUMN project_id DROP NOT NULL,
        ALTER COLUMN billable DROP NOT NULL,
        ALTER COLUMN billable DROP DEFAULT,
        ALTER COLUMN schedule_end DROP NOT NULL,
        ALTER COLUMN schedule_start DROP NOT NULL;

      ALTER TABLE operations.work_orders
        DROP COLUMN IF EXISTS billable,
        DROP COLUMN IF EXISTS schedule_end;
      ALTER TABLE operations.work_orders RENAME COLUMN schedule_start TO scheduled_date;
    `);
  }
}
