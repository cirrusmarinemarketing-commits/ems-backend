"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const db_error_util_1 = require("./db-error.util");
// claude_prompt.txt (Phase 1.2): no existing spec file for this util --
// added to cover the two index names rethrowEmployeeCodeOrDbError must now
// recognize (idx_employees_employee_code, the actual index UserAccessService
// writes against; idx_users_employee_code, the legacy one team-members.
// service.ts still writes against) without breaking the username check or
// the generic fallback for an unrelated constraint.
//
// QueryFailedError's own constructor (node_modules/typeorm/error/
// QueryFailedError.js) spreads every property of `driverError` except
// `name` directly onto the created error instance -- confirmed by reading
// it, not assumed -- which is exactly how `err.constraint`/`err.code` end
// up readable the way both functions under test expect.
function fakeUniqueViolation(constraint) {
    return new typeorm_1.QueryFailedError('INSERT ...', [], {
        name: 'error',
        code: '23505',
        constraint,
        message: `duplicate key value violates unique constraint "${constraint}"`,
    });
}
(0, node_test_1.test)('rethrowEmployeeCodeOrDbError: idx_employees_employee_code (the actual index) is recognized as an employee-code duplicate', () => {
    strict_1.default.throws(() => (0, db_error_util_1.rethrowEmployeeCodeOrDbError)(fakeUniqueViolation('idx_employees_employee_code')), (err) => err instanceof common_1.ConflictException &&
        err.message === 'This employee code is already used by another employee');
});
(0, node_test_1.test)('rethrowEmployeeCodeOrDbError: idx_users_employee_code (legacy, still used by team-members.service.ts) remains recognized', () => {
    strict_1.default.throws(() => (0, db_error_util_1.rethrowEmployeeCodeOrDbError)(fakeUniqueViolation('idx_users_employee_code')), (err) => err instanceof common_1.ConflictException &&
        err.message === 'This employee code is already used by another employee');
});
(0, node_test_1.test)('rethrowEmployeeCodeOrDbError: the username unique index keeps its own distinct message', () => {
    strict_1.default.throws(() => (0, db_error_util_1.rethrowEmployeeCodeOrDbError)(fakeUniqueViolation('idx_users_username_lower')), (err) => err instanceof common_1.ConflictException && err.message === 'This username is already taken');
});
(0, node_test_1.test)('rethrowEmployeeCodeOrDbError: an unrelated unique violation falls through to the generic 409, unchanged', () => {
    strict_1.default.throws(() => (0, db_error_util_1.rethrowEmployeeCodeOrDbError)(fakeUniqueViolation('some_other_unique_index')), (err) => err instanceof common_1.ConflictException &&
        typeof err.message === 'string' &&
        err.message.includes('some_other_unique_index'));
});
(0, node_test_1.test)('rethrowDbError: a plain unique violation (no constraint-specific handling) still becomes a clean 409', () => {
    strict_1.default.throws(() => (0, db_error_util_1.rethrowDbError)(fakeUniqueViolation('whatever_unique_index')), (thrown) => thrown instanceof common_1.ConflictException);
});
