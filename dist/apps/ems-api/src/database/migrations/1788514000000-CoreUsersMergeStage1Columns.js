"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoreUsersMergeStage1Columns1788514000000 = void 0;
class CoreUsersMergeStage1Columns1788514000000 {
    constructor() {
        this.name = 'CoreUsersMergeStage1Columns1788514000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE core.users ADD COLUMN can_login boolean NOT NULL DEFAULT true;

      ALTER TABLE core.users ALTER COLUMN external_subject DROP NOT NULL;

      ALTER TABLE core.users ADD COLUMN employee_code bigint;
      CREATE UNIQUE INDEX idx_users_employee_code ON core.users (employee_code) WHERE employee_code IS NOT NULL;

      CREATE UNIQUE INDEX idx_users_email_lower ON core.users (lower(email)) WHERE email IS NOT NULL;
    `);
    }
    async down(queryRunner) {
        // Restoring external_subject NOT NULL will fail if any row was given a
        // NULL subject by a later stage in the meantime (expected once Stage 2
        // starts inserting no-login people) -- that failure is correct, not a
        // bug in this migration: it means data now depends on the nullability
        // this stage introduced, so reverting Stage 1 alone is no longer safe
        // and Stage 2's own down() must run first.
        await queryRunner.query(`
      DROP INDEX IF EXISTS core.idx_users_email_lower;
      DROP INDEX IF EXISTS core.idx_users_employee_code;
      ALTER TABLE core.users DROP COLUMN IF EXISTS employee_code;
      ALTER TABLE core.users ALTER COLUMN external_subject SET NOT NULL;
      ALTER TABLE core.users DROP COLUMN IF EXISTS can_login;
    `);
    }
}
exports.CoreUsersMergeStage1Columns1788514000000 = CoreUsersMergeStage1Columns1788514000000;
