import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ConflictException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { rethrowDbError, rethrowEmployeeCodeOrDbError } from './db-error.util';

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
function fakeUniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError('INSERT ...', [], {
    name: 'error',
    code: '23505',
    constraint,
    message: `duplicate key value violates unique constraint "${constraint}"`,
  } as unknown as Error);
}

test('rethrowEmployeeCodeOrDbError: idx_employees_employee_code (the actual index) is recognized as an employee-code duplicate', () => {
  assert.throws(
    () => rethrowEmployeeCodeOrDbError(fakeUniqueViolation('idx_employees_employee_code')),
    (err: unknown) =>
      err instanceof ConflictException &&
      err.message === 'This employee code is already used by another employee',
  );
});

test('rethrowEmployeeCodeOrDbError: idx_users_employee_code (legacy, still used by team-members.service.ts) remains recognized', () => {
  assert.throws(
    () => rethrowEmployeeCodeOrDbError(fakeUniqueViolation('idx_users_employee_code')),
    (err: unknown) =>
      err instanceof ConflictException &&
      err.message === 'This employee code is already used by another employee',
  );
});

test('rethrowEmployeeCodeOrDbError: the username unique index keeps its own distinct message', () => {
  assert.throws(
    () => rethrowEmployeeCodeOrDbError(fakeUniqueViolation('idx_users_username_lower')),
    (err: unknown) =>
      err instanceof ConflictException && err.message === 'This username is already taken',
  );
});

test('rethrowEmployeeCodeOrDbError: an unrelated unique violation falls through to the generic 409, unchanged', () => {
  assert.throws(
    () => rethrowEmployeeCodeOrDbError(fakeUniqueViolation('some_other_unique_index')),
    (err: unknown) =>
      err instanceof ConflictException &&
      typeof err.message === 'string' &&
      err.message.includes('some_other_unique_index'),
  );
});

test('rethrowDbError: a plain unique violation (no constraint-specific handling) still becomes a clean 409', () => {
  assert.throws(
    () => rethrowDbError(fakeUniqueViolation('whatever_unique_index')),
    (thrown: unknown) => thrown instanceof ConflictException,
  );
});
