// Migration (Office reports become standalone Daily Task Reports): adds
// operations.technician_reports.report_kind ('field'/'office', NOT NULL,
// no column DEFAULT -- every future insert sets it explicitly at
// TechnicianReportService.create()'s two entity-construction sites, rather
// than relying on a default that would silently mask a path that forgot
// to). Backfilled once, live, from the only signal that already
// distinguishes the two shapes today: work_order_id IS NOT NULL -> 'field',
// else 'office'.
//
// Also drops the NOT NULL constraint on work_type and hours_worked -- the
// only two technician-shaped columns among {work_type, hours_worked,
// overtime_hours, labor_rate, location} that weren't already nullable
// (confirmed live via information_schema before writing this). The office
// create path (technician-reports.service.ts) stops setting all five of
// them from this migration's application forward; existing office-report
// rows created before this migration keep whatever values they already
// have (a real Project/labor-rate/hours shape) -- deliberately not
// rewritten here, per the task's own "don't rewrite history" instruction.
import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportKindAndOfficeReportDecoupling1788508000000 implements MigrationInterface {
  name = 'ReportKindAndOfficeReportDecoupling1788508000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE operations.report_kind AS ENUM ('field', 'office');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      -- Nullable first so the backfill below can run, then locked to NOT
      -- NULL once every row genuinely has a value -- no permanent column
      -- DEFAULT, so a future insert that forgets to set this explicitly
      -- fails loudly instead of silently defaulting to the wrong kind.
      ALTER TABLE operations.technician_reports
        ADD COLUMN IF NOT EXISTS report_kind operations.report_kind;

      UPDATE operations.technician_reports
      SET report_kind = CASE WHEN work_order_id IS NOT NULL THEN 'field' ELSE 'office' END::operations.report_kind
      WHERE report_kind IS NULL;

      ALTER TABLE operations.technician_reports
        ALTER COLUMN report_kind SET NOT NULL;

      ALTER TABLE operations.technician_reports
        ALTER COLUMN work_type DROP NOT NULL;

      ALTER TABLE operations.technician_reports
        ALTER COLUMN hours_worked DROP NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.technician_reports
        ALTER COLUMN hours_worked SET NOT NULL;

      ALTER TABLE operations.technician_reports
        ALTER COLUMN work_type SET NOT NULL;

      ALTER TABLE operations.technician_reports DROP COLUMN IF EXISTS report_kind;
      DROP TYPE IF EXISTS operations.report_kind;
    `);
  }
}
