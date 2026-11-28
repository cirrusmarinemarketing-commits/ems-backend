"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JobPartWorkSession1788502000000 = void 0;
class JobPartWorkSession1788502000000 {
    constructor() {
        this.name = 'JobPartWorkSession1788502000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE operations.job_parts
        ADD COLUMN work_session_id uuid REFERENCES hr.work_sessions(id) ON DELETE SET NULL;
      CREATE INDEX idx_job_parts_work_session_id ON operations.job_parts (work_session_id);
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      DROP INDEX IF EXISTS operations.idx_job_parts_work_session_id;
      ALTER TABLE operations.job_parts DROP COLUMN IF EXISTS work_session_id;
    `);
    }
}
exports.JobPartWorkSession1788502000000 = JobPartWorkSession1788502000000;
