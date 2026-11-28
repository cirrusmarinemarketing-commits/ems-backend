"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportKindAndOfficeReportDecoupling1788508000000 = void 0;
class ReportKindAndOfficeReportDecoupling1788508000000 {
    constructor() {
        this.name = 'ReportKindAndOfficeReportDecoupling1788508000000';
    }
    async up(queryRunner) {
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
    async down(queryRunner) {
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
exports.ReportKindAndOfficeReportDecoupling1788508000000 = ReportKindAndOfficeReportDecoupling1788508000000;
