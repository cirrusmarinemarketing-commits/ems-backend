"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TechnicianReportDateTime1788495000000 = void 0;
// [Technician Report automatic fields] `date` was a bare `date` column;
// "the report should default to the exact date and time when the report is
// created" needs a real instant, not just a calendar day. Existing rows
// keep their original calendar date, cast to midnight UTC on that date --
// there is no time-of-day to recover for rows created before this change --
// while every future row gets a real timestamp from
// TechnicianReportService.create() (see that service for why `date` is no
// longer client-supplied on create).
class TechnicianReportDateTime1788495000000 {
    constructor() {
        this.name = 'TechnicianReportDateTime1788495000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE operations.technician_reports ALTER COLUMN date TYPE timestamptz USING date::timestamptz;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE operations.technician_reports ALTER COLUMN date TYPE date USING date::date;
    `);
    }
}
exports.TechnicianReportDateTime1788495000000 = TechnicianReportDateTime1788495000000;
