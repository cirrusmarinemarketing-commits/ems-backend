// Migration 0002 (DATABASE_V3.md §31): the general Employee Work Management
// + Payroll extension. Adds 7 new hr tables (work_assignments, work_sessions,
// work_progress_updates, compensation, payroll_periods, payroll_components,
// payroll_line_items), extends hr.payroll_status with 'calculated'/'reviewed',
// and extends hr.payroll_records with payroll_period_id/adjusts_record_id +
// a finalization-immutability trigger. database/schema.sql (the fresh-install
// file) already reflects this as of §31 -- this migration is what actually
// applies it to a database that was built before §31 existed (e.g. cirrus_db).
import { MigrationInterface, QueryRunner } from 'typeorm';

export class EmployeeWorkManagementAndPayroll1788486000000 implements MigrationInterface {
  name = 'EmployeeWorkManagementAndPayroll1788486000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE hr.work_assignments (
        id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        team_member_id    uuid NOT NULL REFERENCES hr.team_members(id) ON DELETE CASCADE,
        project_id        uuid REFERENCES projects.projects(id) ON DELETE CASCADE,
        work_order_id     uuid REFERENCES operations.work_orders(id) ON DELETE CASCADE,
        scheduled_job_id  uuid REFERENCES operations.scheduled_jobs(id) ON DELETE CASCADE,
        task_id           uuid REFERENCES projects.tasks(id) ON DELETE CASCADE,
        is_primary        boolean NOT NULL DEFAULT false,
        assignment_role   text,
        notes             text,
        assigned_at       timestamptz NOT NULL DEFAULT now(),
        assigned_by       uuid REFERENCES core.users(id) ON DELETE SET NULL,
        created_at        timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_work_assignments_one_target CHECK (num_nonnulls(project_id, work_order_id, scheduled_job_id, task_id) = 1)
      );
      CREATE INDEX idx_work_assignments_team_member ON hr.work_assignments (team_member_id);
      CREATE INDEX idx_work_assignments_project ON hr.work_assignments (project_id);
      CREATE INDEX idx_work_assignments_work_order ON hr.work_assignments (work_order_id);
      CREATE INDEX idx_work_assignments_scheduled_job ON hr.work_assignments (scheduled_job_id);
      CREATE INDEX idx_work_assignments_task ON hr.work_assignments (task_id);

      CREATE TYPE hr.work_session_status AS ENUM ('active','completed','cancelled');

      CREATE TABLE hr.work_sessions (
        id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        team_member_id    uuid NOT NULL REFERENCES hr.team_members(id),
        project_id        uuid REFERENCES projects.projects(id) ON DELETE SET NULL,
        work_order_id     uuid REFERENCES operations.work_orders(id) ON DELETE SET NULL,
        scheduled_job_id  uuid REFERENCES operations.scheduled_jobs(id) ON DELETE SET NULL,
        task_id           uuid REFERENCES projects.tasks(id) ON DELETE SET NULL,
        status            hr.work_session_status NOT NULL DEFAULT 'active',
        check_in_at       timestamptz NOT NULL DEFAULT now(),
        check_out_at      timestamptz,
        duration_minutes numeric(8,2) GENERATED ALWAYS AS (
          CASE WHEN check_out_at IS NULL THEN NULL ELSE EXTRACT(EPOCH FROM (check_out_at - check_in_at)) / 60.0 END
        ) STORED,
        notes             text,
        created_at        timestamptz NOT NULL DEFAULT now(),
        updated_at        timestamptz NOT NULL DEFAULT now(),
        created_by        uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT chk_work_sessions_one_target CHECK (num_nonnulls(project_id, work_order_id, scheduled_job_id, task_id) = 1),
        CONSTRAINT chk_work_sessions_checkout_after_checkin CHECK (check_out_at IS NULL OR check_out_at > check_in_at)
      );
      CREATE INDEX idx_work_sessions_team_member ON hr.work_sessions (team_member_id);
      CREATE UNIQUE INDEX idx_work_sessions_one_open_per_employee ON hr.work_sessions (team_member_id) WHERE check_out_at IS NULL;
      CREATE TRIGGER trg_work_sessions_set_updated_at BEFORE UPDATE ON hr.work_sessions
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      CREATE TABLE hr.work_progress_updates (
        id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        team_member_id    uuid NOT NULL REFERENCES hr.team_members(id),
        project_id        uuid REFERENCES projects.projects(id) ON DELETE SET NULL,
        work_order_id     uuid REFERENCES operations.work_orders(id) ON DELETE SET NULL,
        scheduled_job_id  uuid REFERENCES operations.scheduled_jobs(id) ON DELETE SET NULL,
        task_id           uuid REFERENCES projects.tasks(id) ON DELETE SET NULL,
        progress_percent  smallint,
        status            text,
        notes             text,
        occurred_at       timestamptz NOT NULL DEFAULT now(),
        created_at        timestamptz NOT NULL DEFAULT now(),
        created_by        uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT chk_work_progress_percent_range CHECK (progress_percent IS NULL OR (progress_percent BETWEEN 0 AND 100))
      );
      CREATE INDEX idx_work_progress_team_member ON hr.work_progress_updates (team_member_id, occurred_at);
      CREATE INDEX idx_work_progress_project ON hr.work_progress_updates (project_id);
      CREATE INDEX idx_work_progress_work_order ON hr.work_progress_updates (work_order_id);
      CREATE INDEX idx_work_progress_scheduled_job ON hr.work_progress_updates (scheduled_job_id);
      CREATE INDEX idx_work_progress_task ON hr.work_progress_updates (task_id);

      CREATE OR REPLACE FUNCTION hr.reject_work_progress_mutation()
      RETURNS trigger AS $BODY$
      BEGIN
        RAISE EXCEPTION 'hr.work_progress_updates is append-only; insert a new update instead of modifying history';
      END; $BODY$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_work_progress_append_only
        BEFORE UPDATE OR DELETE ON hr.work_progress_updates
        FOR EACH ROW EXECUTE FUNCTION hr.reject_work_progress_mutation();

      CREATE TYPE hr.compensation_type AS ENUM ('salary','hourly','contractor','commission');
      CREATE TYPE hr.payment_frequency AS ENUM ('monthly','biweekly','weekly','hourly');

      CREATE TABLE hr.compensation (
        id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employee_id         uuid NOT NULL REFERENCES hr.team_members(id) ON DELETE CASCADE,
        compensation_type   hr.compensation_type NOT NULL,
        base_salary         numeric(14,2) NOT NULL,
        payment_frequency   hr.payment_frequency NOT NULL DEFAULT 'monthly',
        effective_date      date NOT NULL,
        notes               text,
        created_at          timestamptz NOT NULL DEFAULT now(),
        created_by          uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT chk_compensation_base_salary_nonnegative CHECK (base_salary >= 0)
      );
      CREATE INDEX idx_compensation_employee_effective ON hr.compensation (employee_id, effective_date DESC);

      CREATE OR REPLACE FUNCTION hr.reject_compensation_mutation()
      RETURNS trigger AS $BODY$
      BEGIN
        RAISE EXCEPTION 'hr.compensation is append-only; insert a new row with a later effective_date to change salary, never edit history';
      END; $BODY$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_compensation_append_only
        BEFORE UPDATE OR DELETE ON hr.compensation
        FOR EACH ROW EXECUTE FUNCTION hr.reject_compensation_mutation();

      CREATE TYPE hr.payroll_period_status AS ENUM ('draft','calculating','calculated','reviewed','approved','paid');

      CREATE TABLE hr.payroll_periods (
        id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name              text NOT NULL,
        period_start      date NOT NULL,
        period_end        date NOT NULL,
        status            hr.payroll_period_status NOT NULL DEFAULT 'draft',
        calculation_date  timestamptz,
        reviewed_at       timestamptz,
        reviewed_by       uuid REFERENCES core.users(id) ON DELETE SET NULL,
        approved_at       timestamptz,
        approved_by       uuid REFERENCES core.users(id) ON DELETE SET NULL,
        paid_at           timestamptz,
        notes             text,
        created_at        timestamptz NOT NULL DEFAULT now(),
        updated_at        timestamptz NOT NULL DEFAULT now(),
        created_by        uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT chk_payroll_periods_end_after_start CHECK (period_end >= period_start)
      );
      CREATE UNIQUE INDEX idx_payroll_periods_dates ON hr.payroll_periods (period_start, period_end);
      CREATE TRIGGER trg_payroll_periods_set_updated_at BEFORE UPDATE ON hr.payroll_periods
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      CREATE TYPE hr.payroll_component_type AS ENUM ('earning','deduction');

      CREATE TABLE hr.payroll_components (
        id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code              text NOT NULL,
        name              text NOT NULL,
        component_type    hr.payroll_component_type NOT NULL,
        is_statutory      boolean NOT NULL DEFAULT false,
        is_active         boolean NOT NULL DEFAULT true,
        description       text,
        created_at        timestamptz NOT NULL DEFAULT now(),
        updated_at        timestamptz NOT NULL DEFAULT now(),
        created_by        uuid NOT NULL REFERENCES core.users(id)
      );
      CREATE UNIQUE INDEX idx_payroll_components_code ON hr.payroll_components (code);
      CREATE TRIGGER trg_payroll_components_set_updated_at BEFORE UPDATE ON hr.payroll_components
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
    `);

    // ALTER TYPE ... ADD VALUE must not be used in the same transaction it
    // was added in -- run it as its own statement, and never reference
    // 'calculated'/'reviewed' anywhere else in this migration.
    await queryRunner.query(`ALTER TYPE hr.payroll_status ADD VALUE IF NOT EXISTS 'calculated' BEFORE 'approved';`);
    await queryRunner.query(`ALTER TYPE hr.payroll_status ADD VALUE IF NOT EXISTS 'reviewed' AFTER 'calculated';`);

    await queryRunner.query(`
      ALTER TABLE hr.payroll_records
        ADD COLUMN payroll_period_id uuid REFERENCES hr.payroll_periods(id) ON DELETE SET NULL,
        ADD COLUMN adjusts_record_id uuid REFERENCES hr.payroll_records(id) ON DELETE SET NULL,
        ADD COLUMN reviewed_at timestamptz,
        ADD COLUMN reviewed_by uuid REFERENCES core.users(id) ON DELETE SET NULL,
        ADD COLUMN approved_at timestamptz,
        ADD COLUMN approved_by uuid REFERENCES core.users(id) ON DELETE SET NULL,
        ADD COLUMN paid_at timestamptz;
      CREATE INDEX idx_payroll_records_period ON hr.payroll_records (payroll_period_id);

      CREATE OR REPLACE FUNCTION hr.guard_payroll_finalization()
      RETURNS trigger AS $BODY$
      BEGIN
        IF OLD.status = 'paid' THEN
          RAISE EXCEPTION 'payroll_records % is paid and fully frozen; insert a new record referencing it via adjusts_record_id instead of editing it', OLD.id;
        END IF;

        IF OLD.status = 'approved' THEN
          IF NEW.status = 'approved' THEN
            RAISE EXCEPTION 'payroll_records % is approved; only a transition to paid is allowed, not further edits', OLD.id;
          END IF;
          IF NEW.status <> 'paid' THEN
            RAISE EXCEPTION 'payroll_records % is approved; the only legal next status is paid, not %', OLD.id, NEW.status;
          END IF;
          IF (to_jsonb(OLD) - 'status' - 'updated_at' - 'paid_at' - 'gross_pay' - 'total_deductions' - 'net_pay')
             IS DISTINCT FROM
             (to_jsonb(NEW) - 'status' - 'updated_at' - 'paid_at' - 'gross_pay' - 'total_deductions' - 'net_pay') THEN
            RAISE EXCEPTION 'payroll_records % is approved; only status (-> paid) and paid_at may change, no other field', OLD.id;
          END IF;
        END IF;

        RETURN NEW;
      END; $BODY$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_guard_payroll_finalization
        BEFORE UPDATE ON hr.payroll_records
        FOR EACH ROW EXECUTE FUNCTION hr.guard_payroll_finalization();

      CREATE TABLE hr.payroll_line_items (
        id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        payroll_record_id        uuid NOT NULL REFERENCES hr.payroll_records(id) ON DELETE CASCADE,
        component_id              uuid REFERENCES hr.payroll_components(id) ON DELETE SET NULL,
        component_code_snapshot  text NOT NULL,
        component_name_snapshot  text NOT NULL,
        component_type            hr.payroll_component_type NOT NULL,
        amount                    numeric(14,2) NOT NULL,
        notes                     text,
        created_at                timestamptz NOT NULL DEFAULT now(),
        created_by                uuid NOT NULL REFERENCES core.users(id)
      );
      CREATE INDEX idx_payroll_line_items_record ON hr.payroll_line_items (payroll_record_id);
      CREATE INDEX idx_payroll_line_items_component ON hr.payroll_line_items (component_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS hr.payroll_line_items;
      DROP TRIGGER IF EXISTS trg_guard_payroll_finalization ON hr.payroll_records;
      DROP FUNCTION IF EXISTS hr.guard_payroll_finalization();
      ALTER TABLE hr.payroll_records
        DROP COLUMN IF EXISTS payroll_period_id,
        DROP COLUMN IF EXISTS adjusts_record_id,
        DROP COLUMN IF EXISTS reviewed_at,
        DROP COLUMN IF EXISTS reviewed_by,
        DROP COLUMN IF EXISTS approved_at,
        DROP COLUMN IF EXISTS approved_by,
        DROP COLUMN IF EXISTS paid_at;
      DROP TABLE IF EXISTS hr.payroll_components;
      DROP TABLE IF EXISTS hr.payroll_periods;
      DROP TYPE IF EXISTS hr.payroll_period_status;
      DROP TYPE IF EXISTS hr.payroll_component_type;
      DROP TABLE IF EXISTS hr.compensation;
      DROP TYPE IF EXISTS hr.compensation_type;
      DROP TYPE IF EXISTS hr.payment_frequency;
      DROP TABLE IF EXISTS hr.work_progress_updates;
      DROP TABLE IF EXISTS hr.work_sessions;
      DROP TYPE IF EXISTS hr.work_session_status;
      DROP TABLE IF EXISTS hr.work_assignments;
    `);
    // Note: 'calculated'/'reviewed' cannot be removed from hr.payroll_status
    // (Postgres has no DROP VALUE for enums) -- rolling back this migration
    // leaves those two labels in the type, unused. Documented, not silently
    // hidden.
  }
}
