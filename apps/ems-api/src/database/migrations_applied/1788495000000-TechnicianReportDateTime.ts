import { MigrationInterface, QueryRunner } from 'typeorm';

// [Technician Report automatic fields] `date` was a bare `date` column;
// "the report should default to the exact date and time when the report is
// created" needs a real instant, not just a calendar day. Existing rows
// keep their original calendar date, cast to midnight UTC on that date --
// there is no time-of-day to recover for rows created before this change --
// while every future row gets a real timestamp from
// TechnicianReportService.create() (see that service for why `date` is no
// longer client-supplied on create).
export class TechnicianReportDateTime1788495000000 implements MigrationInterface {
  name = 'TechnicianReportDateTime1788495000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.technician_reports ALTER COLUMN date TYPE timestamptz USING date::timestamptz;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE operations.technician_reports ALTER COLUMN date TYPE date USING date::date;
    `);
  }
}
