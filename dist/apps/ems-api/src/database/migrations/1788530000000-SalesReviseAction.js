"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SalesReviseAction1788530000000 = void 0;
class SalesReviseAction1788530000000 {
    constructor() {
        this.name = 'SalesReviseAction1788530000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`ALTER TYPE core.permission_action ADD VALUE IF NOT EXISTS 'revise';`);
    }
    async down() {
        // Postgres has no `DROP VALUE` for enums -- removing one requires
        // recreating the whole type (dropping and recreating
        // core.permission_action with every column that uses it converted
        // first), which is far outside this task's scope and would be unsafe to
        // attempt generically in down() without knowing every row safely lacks
        // 'revise'. If `sales.revise` is ever fully decommissioned, reverting
        // this specific enum value is a deliberate, separate, manually-reviewed
        // operation -- not something this migration attempts automatically.
    }
}
exports.SalesReviseAction1788530000000 = SalesReviseAction1788530000000;
