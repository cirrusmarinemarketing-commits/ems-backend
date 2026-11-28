"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompaniesToCore1788546000000 = void 0;
// claude_prompt.txt ("companies now live in core"): the actual schema
// change (core.companies, core.company_bank_accounts, dropping
// inventory.companies, repointing inventory.items.company_id and
// sales.quotations.company_id, making core.departments.company_id NOT
// NULL) was already applied directly to the live database before this
// task started -- this file exists only so `schema_migrations` has a
// matching tracked record for it (`CompaniesToCore1788546000000`, the
// exact class name and timestamp the task specifies), consistent with
// this repo's recurring pattern of live-DB changes applied ahead of their
// tracked migration file. Deliberately empty: this task's own rule is
// "Do not change or re-run" the migration -- up()/down() do nothing, so
// running this migration (now or on a fresh database) is a no-op, not a
// re-application of a change that already happened.
class CompaniesToCore1788546000000 {
    constructor() {
        this.name = 'CompaniesToCore1788546000000';
    }
    async up(queryRunner) { }
    async down(queryRunner) { }
}
exports.CompaniesToCore1788546000000 = CompaniesToCore1788546000000;
