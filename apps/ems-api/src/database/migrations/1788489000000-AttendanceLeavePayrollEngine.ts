// Migration (DATABASE_V3.md §32): Phase 2 -- Attendance, Leave & Payroll
// Calculation Engine. Adds hr.working_schedules and hr.payroll_policy_settings
// (both append-only, effective-dated -- same pattern as hr.compensation) and
// hr.payroll_calculation_snapshots (the frozen calculation-inputs audit trail
// behind one hr.payroll_records row), plus a payroll_treatment column +
// enum on the pre-existing hr.leave_requests so the paid/unpaid decision is
// made by a reviewer, never the requesting employee.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AttendanceLeavePayrollEngine1788489000000 implements MigrationInterface {
  name = 'AttendanceLeavePayrollEngine1788489000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE hr.working_schedules (
        id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        employee_id            uuid NOT NULL REFERENCES hr.team_members(id) ON DELETE CASCADE,
        working_days_per_week  smallint NOT NULL,
        hours_per_day          numeric(4,2) NOT NULL,
        effective_date         date NOT NULL,
        notes                  text,
        created_at             timestamptz NOT NULL DEFAULT now(),
        created_by             uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT chk_working_schedules_days_per_week CHECK (working_days_per_week BETWEEN 1 AND 7),
        CONSTRAINT chk_working_schedules_hours_per_day CHECK (hours_per_day > 0 AND hours_per_day <= 24)
      );
      CREATE INDEX idx_working_schedules_employee_effective ON hr.working_schedules (employee_id, effective_date DESC);

      CREATE OR REPLACE FUNCTION hr.reject_working_schedule_mutation()
      RETURNS trigger AS $BODY$
      BEGIN
        RAISE EXCEPTION 'hr.working_schedules is append-only; insert a new row with a later effective_date to change a schedule, never edit history';
      END; $BODY$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_working_schedule_append_only
        BEFORE UPDATE OR DELETE ON hr.working_schedules
        FOR EACH ROW EXECUTE FUNCTION hr.reject_working_schedule_mutation();

      CREATE TABLE hr.payroll_policy_settings (
        id                                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        effective_date                              date NOT NULL,
        social_security_employee_rate               numeric(6,4),
        social_security_employer_rate               numeric(6,4),
        social_security_salary_cap                  numeric(14,2),
        social_security_eligible_employment_types   text[] NOT NULL DEFAULT ARRAY['full_time']::text[],
        overtime_rate_multiplier                    numeric(5,2),
        notes                                       text,
        created_at                                  timestamptz NOT NULL DEFAULT now(),
        created_by                                  uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT chk_payroll_policy_sso_employee_rate CHECK (social_security_employee_rate IS NULL OR social_security_employee_rate BETWEEN 0 AND 1),
        CONSTRAINT chk_payroll_policy_sso_employer_rate CHECK (social_security_employer_rate IS NULL OR social_security_employer_rate BETWEEN 0 AND 1),
        CONSTRAINT chk_payroll_policy_ot_multiplier CHECK (overtime_rate_multiplier IS NULL OR overtime_rate_multiplier > 0)
      );
      CREATE INDEX idx_payroll_policy_settings_effective ON hr.payroll_policy_settings (effective_date DESC);

      CREATE OR REPLACE FUNCTION hr.reject_payroll_policy_mutation()
      RETURNS trigger AS $BODY$
      BEGIN
        RAISE EXCEPTION 'hr.payroll_policy_settings is append-only; insert a new row with a later effective_date to change policy, never edit history';
      END; $BODY$ LANGUAGE plpgsql;

      CREATE TRIGGER trg_payroll_policy_settings_append_only
        BEFORE UPDATE OR DELETE ON hr.payroll_policy_settings
        FOR EACH ROW EXECUTE FUNCTION hr.reject_payroll_policy_mutation();

      CREATE TABLE hr.payroll_calculation_snapshots (
        id                              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        payroll_record_id              uuid NOT NULL UNIQUE REFERENCES hr.payroll_records(id) ON DELETE CASCADE,
        working_schedule_id            uuid REFERENCES hr.working_schedules(id) ON DELETE SET NULL,
        policy_settings_id             uuid REFERENCES hr.payroll_policy_settings(id) ON DELETE SET NULL,
        working_days_per_week_used     smallint,
        hours_per_day_used             numeric(4,2),
        working_days_in_period         numeric(5,2) NOT NULL,
        expected_hours                  numeric(8,2) NOT NULL,
        actual_hours                    numeric(8,2) NOT NULL,
        overtime_hours                  numeric(8,2) NOT NULL DEFAULT 0,
        overtime_rate_multiplier_used  numeric(5,2),
        paid_leave_days                 numeric(5,2) NOT NULL DEFAULT 0,
        unpaid_leave_days               numeric(5,2) NOT NULL DEFAULT 0,
        absent_days                     numeric(5,2) NOT NULL DEFAULT 0,
        social_security_eligible       boolean NOT NULL DEFAULT false,
        social_security_rate_used      numeric(6,4),
        social_security_base_used      numeric(14,2),
        notes                           text,
        created_at                      timestamptz NOT NULL DEFAULT now(),
        created_by                      uuid NOT NULL REFERENCES core.users(id)
      );
      CREATE INDEX idx_payroll_calc_snapshots_record ON hr.payroll_calculation_snapshots (payroll_record_id);

      CREATE TYPE hr.leave_payroll_treatment AS ENUM ('paid','unpaid');

      ALTER TABLE hr.leave_requests ADD COLUMN payroll_treatment hr.leave_payroll_treatment;
      ALTER TABLE hr.leave_requests ADD CONSTRAINT chk_leave_requests_payroll_treatment_requires_approval CHECK (
        (status = 'approved' AND payroll_treatment IS NOT NULL) OR
        (status <> 'approved' AND payroll_treatment IS NULL)
      );
      CREATE INDEX idx_leave_requests_employee_dates ON hr.leave_requests (employee_id, start_date, end_date);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS hr.idx_leave_requests_employee_dates;
      ALTER TABLE hr.leave_requests DROP CONSTRAINT IF EXISTS chk_leave_requests_payroll_treatment_requires_approval;
      ALTER TABLE hr.leave_requests DROP COLUMN IF EXISTS payroll_treatment;
      DROP TYPE IF EXISTS hr.leave_payroll_treatment;

      DROP TABLE IF EXISTS hr.payroll_calculation_snapshots;

      DROP TABLE IF EXISTS hr.payroll_policy_settings;
      DROP FUNCTION IF EXISTS hr.reject_payroll_policy_mutation();

      DROP TABLE IF EXISTS hr.working_schedules;
      DROP FUNCTION IF EXISTS hr.reject_working_schedule_mutation();
    `);
  }
}
