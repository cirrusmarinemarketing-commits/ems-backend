// Migration (v109): formally adopts `database/migrations/work_time_migration.sql`
// into this app's own TypeORM ledger. That script -- 2 new enums
// (hr.holiday_type, hr.holiday_ot_rule), 3 new tables (hr.company_holidays,
// hr.company_working_schedules, hr.company_working_schedule_days), 3 new
// append-only trigger guards, and 2 new hr.payroll_policy_settings columns
// (ot_weekday_multiplier, ot_holiday_multiplier) -- was run directly
// against the database (confirmed by the user: they ran it themselves),
// outside this app's own `npm run migration:run`, so it left no
// `schema_migrations` entry (traced in full in PROGRESS_LOG.md v107).
//
// Every one of these objects already exists live. This migration's up()
// is NOT a second real execution -- it's the exact same idempotent DDL
// `work_time_migration.sql` itself already uses (IF NOT EXISTS / duplicate_object
// / duplicate_column guards throughout, reproduced verbatim including its
// own Thai-language inline comments), so running it against the current
// live database is a no-op by design: its only real effect is the
// `schema_migrations` row this migration's own execution adds, bringing
// the ledger in line with what's actually live. No BEGIN/COMMIT here --
// TypeORM already runs each migration inside its own transaction.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdoptWorkTimeMigration1788510000000 implements MigrationInterface {
  name = 'AdoptWorkTimeMigration1788510000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      -- 1) Enums
      DO $$ BEGIN
        CREATE TYPE hr.holiday_type AS ENUM ('public', 'company', 'special');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      DO $$ BEGIN
        CREATE TYPE hr.holiday_ot_rule AS ENUM ('hourly', 'none');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      -- hourly = คิด OT รายชั่วโมง (ตามที่ตกลง)
      -- none   = วันหยุดแต่ไม่คิด OT (เผื่อใช้ภายหลัง)

      -- 2) Company working schedule (header, append-only by effective_date)
      CREATE TABLE IF NOT EXISTS hr.company_working_schedules (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name            text NOT NULL,
        effective_date  date NOT NULL,
        notes           text,
        created_at      timestamptz NOT NULL DEFAULT now(),
        created_by      uuid NOT NULL REFERENCES core.users(id)
      );

      CREATE INDEX IF NOT EXISTS idx_company_working_schedules_effective
        ON hr.company_working_schedules (effective_date DESC);

      -- 3) Company schedule days (one row per DOW)
      CREATE TABLE IF NOT EXISTS hr.company_working_schedule_days (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        schedule_id     uuid NOT NULL
                          REFERENCES hr.company_working_schedules(id) ON DELETE CASCADE,
        day_of_week     smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
        is_working_day  boolean NOT NULL DEFAULT true,
        start_time      time,
        end_time        time,
        hours_per_day   numeric(4,2),
        CONSTRAINT uq_company_schedule_day UNIQUE (schedule_id, day_of_week),
        CONSTRAINT chk_company_day_times CHECK (
          (
            is_working_day = false
            AND start_time IS NULL
            AND end_time IS NULL
            AND hours_per_day IS NULL
          )
          OR
          (
            is_working_day = true
            AND start_time IS NOT NULL
            AND end_time IS NOT NULL
            AND end_time > start_time
            AND hours_per_day IS NOT NULL
            AND hours_per_day > 0
            AND hours_per_day <= 24
          )
        )
      );

      CREATE INDEX IF NOT EXISTS idx_company_schedule_days_schedule
        ON hr.company_working_schedule_days (schedule_id, day_of_week);

      -- 4) Company holidays
      CREATE TABLE IF NOT EXISTS hr.company_holidays (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        holiday_date    date NOT NULL,
        name            text NOT NULL,
        holiday_type    hr.holiday_type NOT NULL DEFAULT 'public',
        is_paid         boolean NOT NULL DEFAULT true,
        ot_rule         hr.holiday_ot_rule NOT NULL DEFAULT 'hourly',
        ot_multiplier   numeric(5,2),   -- NULL = ใช้จาก payroll_policy_settings
        notes           text,
        created_at      timestamptz NOT NULL DEFAULT now(),
        created_by      uuid NOT NULL REFERENCES core.users(id),
        CONSTRAINT uq_company_holidays_date UNIQUE (holiday_date),
        CONSTRAINT chk_holiday_ot_multiplier CHECK (
          ot_multiplier IS NULL OR ot_multiplier > 0
        )
      );

      CREATE INDEX IF NOT EXISTS idx_company_holidays_date
        ON hr.company_holidays (holiday_date);

      -- 5) Extend payroll policy (optional OT split) -- additive columns only
      DO $$ BEGIN
        ALTER TABLE hr.payroll_policy_settings
          ADD COLUMN ot_weekday_multiplier numeric(5,2);
      EXCEPTION WHEN duplicate_column THEN NULL; END $$;

      DO $$ BEGIN
        ALTER TABLE hr.payroll_policy_settings
          ADD COLUMN ot_holiday_multiplier numeric(5,2);
      EXCEPTION WHEN duplicate_column THEN NULL; END $$;

      -- ถ้ายังไม่มีค่า แยกจาก overtime_rate_multiplier เดิมได้ตอน seed
      -- ไม่ใส่ NOT NULL เพื่อไม่พังแถวเก่า

      DO $$ BEGIN
        ALTER TABLE hr.payroll_policy_settings
          ADD CONSTRAINT chk_payroll_policy_ot_weekday
          CHECK (ot_weekday_multiplier IS NULL OR ot_weekday_multiplier > 0);
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      DO $$ BEGIN
        ALTER TABLE hr.payroll_policy_settings
          ADD CONSTRAINT chk_payroll_policy_ot_holiday
          CHECK (ot_holiday_multiplier IS NULL OR ot_holiday_multiplier > 0);
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      -- 6) Append-only guards for new tables
      CREATE OR REPLACE FUNCTION hr.reject_company_schedule_mutation()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION
          'hr.company_working_schedules is append-only; insert a new row with a later effective_date, never edit history';
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_company_working_schedules_append_only
        ON hr.company_working_schedules;
      CREATE TRIGGER trg_company_working_schedules_append_only
        BEFORE UPDATE OR DELETE ON hr.company_working_schedules
        FOR EACH ROW EXECUTE FUNCTION hr.reject_company_schedule_mutation();

      -- days: อนุญาตให้แก้ได้เฉพาะตอนยัง draft ชุดใหม่ -- รอบนี้ล็อกทั้งตารางให้สอดคล้อง header
      CREATE OR REPLACE FUNCTION hr.reject_company_schedule_days_mutation()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION
          'hr.company_working_schedule_days is append-only with its parent schedule; create a new company schedule version instead';
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_company_schedule_days_append_only
        ON hr.company_working_schedule_days;
      CREATE TRIGGER trg_company_schedule_days_append_only
        BEFORE UPDATE OR DELETE ON hr.company_working_schedule_days
        FOR EACH ROW EXECUTE FUNCTION hr.reject_company_schedule_days_mutation();

      -- holidays: อนุญาต UPDATE ชื่อ/หมายเหตุได้ แต่ไม่ลบประวัติง่ายๆ
      -- รอบนี้ล็อก DELETE ไว้ก่อน (ถ้าต้องการ soft-cancel ค่อยเพิ่ม status ทีหลัง)
      CREATE OR REPLACE FUNCTION hr.reject_company_holiday_delete()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION
          'hr.company_holidays rows should not be deleted; insert a correction note or adjust ot_rule instead';
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER IF EXISTS trg_company_holidays_no_delete
        ON hr.company_holidays;
      CREATE TRIGGER trg_company_holidays_no_delete
        BEFORE DELETE ON hr.company_holidays
        FOR EACH ROW EXECUTE FUNCTION hr.reject_company_holiday_delete();
    `);
  }

  // A real reversal, not a no-op -- drops every object this migration's
  // up() (and, live, work_time_migration.sql before it) created. Order
  // matters: triggers before their functions, the FK-child table
  // (company_working_schedule_days) before its parent, both tables before
  // the enum types hr.company_holidays itself depends on.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS trg_company_working_schedules_append_only ON hr.company_working_schedules;
      DROP TRIGGER IF EXISTS trg_company_schedule_days_append_only ON hr.company_working_schedule_days;
      DROP TRIGGER IF EXISTS trg_company_holidays_no_delete ON hr.company_holidays;

      DROP FUNCTION IF EXISTS hr.reject_company_schedule_mutation();
      DROP FUNCTION IF EXISTS hr.reject_company_schedule_days_mutation();
      DROP FUNCTION IF EXISTS hr.reject_company_holiday_delete();

      DROP TABLE IF EXISTS hr.company_working_schedule_days;
      DROP TABLE IF EXISTS hr.company_working_schedules;
      DROP TABLE IF EXISTS hr.company_holidays;

      ALTER TABLE hr.payroll_policy_settings DROP CONSTRAINT IF EXISTS chk_payroll_policy_ot_weekday;
      ALTER TABLE hr.payroll_policy_settings DROP CONSTRAINT IF EXISTS chk_payroll_policy_ot_holiday;
      ALTER TABLE hr.payroll_policy_settings DROP COLUMN IF EXISTS ot_weekday_multiplier;
      ALTER TABLE hr.payroll_policy_settings DROP COLUMN IF EXISTS ot_holiday_multiplier;

      DROP TYPE IF EXISTS hr.holiday_type;
      DROP TYPE IF EXISTS hr.holiday_ot_rule;
    `);
  }
}
