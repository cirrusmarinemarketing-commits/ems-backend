"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rethrowDbError = rethrowDbError;
exports.rethrowEmployeeCodeOrDbError = rethrowEmployeeCodeOrDbError;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
// claude_prompt.txt (Phase 1.1 verification / Phase 1.2 fix): two indexes
// now enforce "employee code must be unique" -- the legacy one on
// core.users (still live for team-members.service.ts's own write path,
// which still targets core.users.employee_code directly) and the one on
// core.employees (what UserAccessService.createUser/updateUser actually
// insert/update against, since the v51/v52 identity work). Both recognized
// so either caller gets the same clean message -- neither index is being
// renamed or changed, per that round's own restriction.
const EMPLOYEE_CODE_UNIQUE_INDEXES = ['idx_users_employee_code', 'idx_employees_employee_code'];
// [Adapt ems-backend to the new core.users schema] idx_users_username_lower
// is a functional unique index (lower(username)) -- Postgres still reports
// the index's own name as the violated `constraint`, same as any other
// unique index, so this is caught the same way as the employee-code one.
const USERNAME_UNIQUE_INDEX = 'idx_users_username_lower';
// Postgres error codes we want to turn into a clean 4xx instead of a raw 500.
// https://www.postgresql.org/docs/current/errcodes-appendix.html
const CHECK_VIOLATION = '23514';
const FOREIGN_KEY_VIOLATION = '23503'; // e.g. inserting a row that references a nonexistent parent
const RESTRICT_VIOLATION = '23001'; // e.g. deleting a row an ON DELETE RESTRICT FK still points at -- a DIFFERENT code from 23503, verified live (inventory.items -> stock_movements)
const UNIQUE_VIOLATION = '23505';
const RAISE_EXCEPTION = 'P0001'; // our own trigger RAISE EXCEPTION calls
// [Merge step 6] e.g. deleting a row an ON DELETE SET NULL FK points at,
// where the child column is itself NOT NULL -- a genuine, pre-existing
// schema inconsistency (confirmed live at the time: inventory.companies
// <- inventory.items.company_id, SET NULL but company_id is NOT NULL),
// not something this app's own code creates. [Companies -> core
// migration, claude_prompt.txt] inventory.companies no longer exists --
// items.company_id now points at core.companies instead; not verified
// whether the same SET-NULL-vs-NOT-NULL inconsistency still holds on the
// new FK (no database access this round -- see the report). Without this
// error code handled, that delete surfaces as a raw, unhandled 500
// instead of a clean 4xx either way.
const NOT_NULL_VIOLATION = '23502';
// A lot of the business rules in this app (the job_parts quantity lifecycle,
// the append-only ledgers, singleton constraints, etc.) are enforced by
// Postgres CHECK constraints and trigger RAISE EXCEPTIONs, not application
// code -- see DATABASE_V2.md / INVENTORY_PARTS_PROPOSAL.md. Call this from a
// service's catch block so a rejected write comes back as a readable 400/409
// instead of an unhandled 500.
function rethrowDbError(err) {
    if (err instanceof typeorm_1.QueryFailedError) {
        const code = err.code;
        const message = err.message;
        if (code === CHECK_VIOLATION || code === RAISE_EXCEPTION) {
            throw new common_1.BadRequestException(message);
        }
        if (code === FOREIGN_KEY_VIOLATION ||
            code === RESTRICT_VIOLATION ||
            code === UNIQUE_VIOLATION ||
            code === NOT_NULL_VIOLATION) {
            throw new common_1.ConflictException(message);
        }
    }
    throw err;
}
// [One person, one set of fields, claude_prompt.txt] idx_users_employee_code's
// own violation, given a clean message instead of rethrowDbError's generic
// "duplicate key value violates unique constraint..." -- moved here from
// team-members.service.ts (where it originated, unexported) so
// UserAccessService can throw the exact same 409/message for the exact same
// constraint on /user-access/users now that it also accepts `employeeCode`,
// per that task's decision 4 ("same validation... same error"), without a
// second, drifting copy of this check.
//
// [Adapt ems-backend to the new core.users schema] Extended, not duplicated,
// for decision 6's "username duplicates... return 409" -- both services'
// create/update paths now also write `username`, so both unique-constraint
// checks live in this one shared function.
function rethrowEmployeeCodeOrDbError(err) {
    if (err instanceof typeorm_1.QueryFailedError) {
        const constraint = err.constraint;
        if (constraint && EMPLOYEE_CODE_UNIQUE_INDEXES.includes(constraint)) {
            throw new common_1.ConflictException('This employee code is already used by another employee');
        }
        if (constraint === USERNAME_UNIQUE_INDEX) {
            throw new common_1.ConflictException('This username is already taken');
        }
    }
    rethrowDbError(err);
}
