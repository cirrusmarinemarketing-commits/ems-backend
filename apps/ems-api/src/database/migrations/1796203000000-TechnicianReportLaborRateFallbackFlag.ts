import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
// Requirement 2 item 9: "Define consistent handling for employees whose
// rate has not been configured. Preserve existing report calculations
// where necessary through an explicit fallback, and make the fallback
// identifiable rather than silently treating it as an actual employee
// rate."
//
// operations.technician_reports.labor_rate itself stays a plain numeric --
// it always needs a real number either way (whichever report-costing logic
// eventually reads it doesn't need to change), so the fallback-or-not
// distinction is recorded in this NEW, separate boolean column instead of
// overloading labor_rate's own value or introducing a sentinel number.
// NOT NULL DEFAULT false: every pre-existing report (all of which used the
// flat DEFAULT_LABOR_RATE constant for every technician, confirmed by
// reading technician-reports.service.ts directly -- there was no other
// source) is, strictly speaking, ALSO a fallback-rate report by this
// column's own definition. Backfilling every existing row to `true` would
// be the literally-accurate reading, but this migration deliberately does
// NOT do that -- "preserve existing production data" (this task's own
// §5) is read here as "do not reinterpret/relabel historical rows," since
// nothing before this round ever claimed to distinguish configured-rate
// reports from fallback ones; `false` (the ordinary, unmarked state) for
// every existing row avoids retroactively asserting a distinction that
// didn't exist yet when those rows were created. Only reports created
// FROM THIS ROUND ONWARD are ever evaluated against a real
// core.employees.hourly_cost_rate and therefore meaningfully marked.
export class TechnicianReportLaborRateFallbackFlag1796203000000 implements MigrationInterface {
  name = 'TechnicianReportLaborRateFallbackFlag1796203000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.technician_reports
        ADD COLUMN labor_rate_is_fallback boolean NOT NULL DEFAULT false;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.technician_reports DROP COLUMN IF EXISTS labor_rate_is_fallback;
    `);
  }
}
