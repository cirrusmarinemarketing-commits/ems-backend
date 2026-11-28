"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RestoreAccessScope1788526000000 = void 0;
class RestoreAccessScope1788526000000 {
    constructor() {
        this.name = 'RestoreAccessScope1788526000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE core.user_access_scope AS ENUM ('field_only', 'office_only', 'hybrid');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      ALTER TABLE core.users
        ADD COLUMN IF NOT EXISTS access_scope core.user_access_scope;
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE core.users DROP COLUMN IF EXISTS access_scope;
      DROP TYPE IF EXISTS core.user_access_scope;
    `);
    }
}
exports.RestoreAccessScope1788526000000 = RestoreAccessScope1788526000000;
