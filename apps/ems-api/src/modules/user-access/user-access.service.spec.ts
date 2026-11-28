import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { UserAccessService } from './user-access.service';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { EmploymentType } from '../team-members/dto/create-team-member.dto';

class FakeUserRepo {
  rows: User[] = [];

  create(partial: Partial<User>): User {
    return Object.assign(new User(), partial);
  }

  async save(entity: User): Promise<User> {
    if (!entity.id) entity.id = `fake-${this.rows.length + 1}`;
    this.rows.push(entity);
    return entity;
  }

  async findOne(opts: { where: Record<string, unknown> }): Promise<User | null> {
    return (
      this.rows.find((r) =>
        Object.entries(opts.where).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v),
      ) ?? null
    );
  }

  async update(where: { id: string }, patch: Partial<User>): Promise<void> {
    const row = this.rows.find((r) => r.id === where.id);
    if (row) Object.assign(row, patch);
  }
}

// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] Same minimal fake as team-members.service.spec.ts's
// own copy -- standing in for StorageService's public surface.
class FakeStorageService {
  saved: { category: string; personId: string }[] = [];
  deleted: string[] = [];
  private counter = 0;

  async saveUpload(category: string, personId: string): Promise<{ storageKey: string }> {
    this.saved.push({ category, personId });
    return { storageKey: `${category}/${personId}/fake-${++this.counter}.png` };
  }

  async delete(key: string): Promise<void> {
    this.deleted.push(key);
  }
}

function fakeUniqueViolation(constraint: string): QueryFailedError {
  const err = new QueryFailedError('', [], new Error('duplicate key value violates unique constraint'));
  Object.assign(err, { code: '23505', constraint });
  return err;
}

type QueryLog = { sql: string; params: unknown[] }[];

function makeFakeQuery(opts: {
  roleExists?: boolean;
  target?: { id: string } | null;
  historyRows?: { table_schema: string; table_name: string; column_name: string }[];
  historyCounts?: Record<string, number>;
}) {
  const queryLog: QueryLog = [];
  const query = async (sql: string, params: unknown[] = []) => {
    queryLog.push({ sql, params });
    if (sql.includes('FROM core.roles')) {
      return opts.roleExists === false ? [] : [{ id: params[0] }];
    }
    if (sql.includes('core.user_roles ur') && sql.includes('core.roles r')) {
      return [];
    }
    if (sql.includes('pg_constraint')) {
      return opts.historyRows ?? [];
    }
    if (sql.includes('SELECT count(*)::int')) {
      const key = sql.match(/"([a-z_]+)"\."([a-z_]+)"\s+WHERE\s+"([a-z_]+)"/)?.slice(1).join('.') ?? '';
      return [{ count: opts.historyCounts?.[key] ?? 0 }];
    }
    // common/profile-photo.util.ts's own raw queries, against whichever
    // FakeUserRepo-backed repo this test's target row lives in -- see
    // makeServiceWithRepo, which closes over the same `repo` param to
    // route these.
    return [];
  };
  return { query, queryLog };
}

function makeServiceWithRepo(repo: FakeUserRepo, opts: { roleExists?: boolean } = {}) {
  const { query: baseQuery, queryLog } = makeFakeQuery(opts);
  const storage = new FakeStorageService();
  const query = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('SELECT profile FROM core.users')) {
      const row = repo.rows.find((r) => r.id === params[0]);
      return row ? [{ profile: row.profile }] : [];
    }
    if (sql.includes('UPDATE core.users SET profile = NULL')) {
      const row = repo.rows.find((r) => r.id === params[0]);
      if (row) row.profile = null;
      return [];
    }
    if (sql.includes('UPDATE core.users SET profile =')) {
      const row = repo.rows.find((r) => r.id === params[1]);
      if (row) row.profile = params[0] as string;
      return [];
    }
    return baseQuery(sql, params);
  };
  const manager = { query, getRepository: () => repo };
  const dataSource = {
    manager,
    query,
    transaction: async (cb: (m: typeof manager) => Promise<unknown>) => cb(manager),
  };
  return {
    service: new UserAccessService(repo as unknown as never, dataSource as unknown as never, storage as unknown as never),
    queryLog,
    storage,
  };
}

function makeServiceForRemove(opts: {
  usersTable?: Set<string>;
  historyRows?: { table_schema: string; table_name: string; column_name: string }[];
  historyCounts?: Record<string, number>;
}) {
  const usersTable = opts.usersTable ?? new Set(['target-1']);
  const repo = new FakeUserRepo();
  for (const id of usersTable) repo.rows.push(Object.assign(new User(), { id }));
  const queryLog: QueryLog = [];
  const query = async (sql: string, params: unknown[] = []) => {
    queryLog.push({ sql, params });
    if (sql.includes('core.user_roles ur') && sql.includes('core.roles r')) return [];
    if (sql.includes('pg_constraint')) return opts.historyRows ?? [];
    if (sql.includes('SELECT count(*)::int')) {
      const key = sql.match(/"([a-z_]+)"\."([a-z_]+)"\s+WHERE\s+"([a-z_]+)"/)?.slice(1).join('.') ?? '';
      return [{ count: opts.historyCounts?.[key] ?? 0 }];
    }
    if (sql.includes('DELETE FROM core.users')) {
      usersTable.delete(params[0] as string);
      repo.rows = repo.rows.filter((r) => r.id !== params[0]);
      return [];
    }
    return [];
  };
  const manager = { query };
  const dataSource = { query, manager, transaction: async (cb: (m: typeof manager) => Promise<unknown>) => cb(manager) };
  const storage = new FakeStorageService();
  return {
    service: new UserAccessService(repo as unknown as never, dataSource as unknown as never, storage as unknown as never),
    queryLog,
    usersTable,
  };
}

// ---- removeUser(): self-delete / not-found / history / no-history (no more kind gate) ----

test('removeUser: caller deleting their own row is rejected (400) before any query runs', async () => {
  const { service, queryLog } = makeServiceForRemove({ usersTable: new Set(['caller-1']) });
  await assert.rejects(() => service.removeUser('caller-1', 'caller-1'), BadRequestException);
  assert.equal(queryLog.length, 0, 'no query should run once the self-delete check fails');
});

test('removeUser: a target that does not exist is 404', async () => {
  const { service } = makeServiceForRemove({ usersTable: new Set() });
  await assert.rejects(() => service.removeUser('missing-1', 'caller-1'), NotFoundException);
});

test('removeUser: an employee (every row is eligible now) deletes the same as any other person', async () => {
  const { service, usersTable } = makeServiceForRemove({
    usersTable: new Set(['target-1']),
    historyRows: [],
  });
  await service.removeUser('target-1', 'caller-1');
  assert.ok(!usersTable.has('target-1'), 'the row itself must be gone -- no kind restriction any more');
});

test('removeUser: real history blocks the delete (409), nothing changed', async () => {
  const { service, usersTable } = makeServiceForRemove({
    usersTable: new Set(['target-1']),
    historyRows: [{ table_schema: 'hr', table_name: 'attendance_records', column_name: 'employee_id' }],
    historyCounts: { 'hr.attendance_records.employee_id': 1 },
  });
  await assert.rejects(() => service.removeUser('target-1', 'caller-1'), ConflictException);
  assert.ok(usersTable.has('target-1'), 'the row itself must still be present');
});

test('removeUser: no history -- row and own user_roles/notifications rows are gone', async () => {
  const { service, queryLog, usersTable } = makeServiceForRemove({
    usersTable: new Set(['target-1']),
    historyRows: [
      { table_schema: 'core', table_name: 'user_roles', column_name: 'user_id' },
      { table_schema: 'core', table_name: 'notifications', column_name: 'user_id' },
      { table_schema: 'core', table_name: 'notification_preferences', column_name: 'user_id' },
      { table_schema: 'hr', table_name: 'attendance_records', column_name: 'employee_id' },
    ],
    historyCounts: { 'hr.attendance_records.employee_id': 0 },
  });
  await service.removeUser('target-1', 'caller-1');
  assert.ok(!usersTable.has('target-1'), 'the row itself must be gone');
  const ownRowDeletes = queryLog.filter(
    (q) =>
      q.sql.includes('DELETE FROM') &&
      (q.sql.includes('"user_roles"') || q.sql.includes('"notifications"') || q.sql.includes('"notification_preferences"')),
  );
  assert.equal(ownRowDeletes.length, 3, 'all three own-row exclusion deletes should have run');
});

test("removeUser: core.user_roles.assigned_by (acting on someone ELSE's row) is NOT excluded -- still counts as history", async () => {
  const { service } = makeServiceForRemove({
    usersTable: new Set(['target-1']),
    historyRows: [{ table_schema: 'core', table_name: 'user_roles', column_name: 'assigned_by' }],
    historyCounts: { 'core.user_roles.assigned_by': 1 },
  });
  await assert.rejects(() => service.removeUser('target-1', 'caller-1'), ConflictException);
});

// ---- createUser()/updateUser(): username+password required; HR fields; roleId ----

function baseCreateDto(overrides: Partial<CreateUserDto> = {}): CreateUserDto {
  return Object.assign(new CreateUserDto(), {
    name: 'New Person',
    username: 'newperson',
    password: 'password123',
    ...overrides,
  });
}

test('createUser: saves the HR fields (department, employeeCode, ...) on a person', async () => {
  const repo = new FakeUserRepo();
  const { service } = makeServiceWithRepo(repo);
  const dto = baseCreateDto({
    email: 'new.login@example.com',
    department: 'Finance',
    address: '1 Main St',
    city: 'Bangkok',
    country: 'Thailand',
    employmentType: EmploymentType.FULL_TIME,
    startDate: '2026-01-01',
    employeeCode: 42,
  });
  const result = await service.createUser(dto, 'caller-1');
  assert.equal(result.department, 'Finance');
  assert.equal(result.address, '1 Main St');
  assert.equal(result.city, 'Bangkok');
  assert.equal(result.country, 'Thailand');
  assert.equal(result.employmentType, 'full_time');
  assert.equal(result.startDate, '2026-01-01');
  assert.equal(result.employeeCode, 42);
  assert.equal(result.externalSubject, null, 'decision 8 -- nothing sets externalSubject any more');
});

test('createUser: HR fields all default to null when omitted -- a person with no HR data at all', async () => {
  const repo = new FakeUserRepo();
  const { service } = makeServiceWithRepo(repo);
  const result = await service.createUser(baseCreateDto(), 'caller-1');
  assert.equal(result.department, null);
  assert.equal(result.employeeCode, null);
});

// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] "Unit tests ... for ... DTO validation of
// accessScope" (rule 3) + decision 2's "all responses include accessScope".

test('createUser: accessScope is saved on create (one of the three values)', async () => {
  const repo = new FakeUserRepo();
  const { service } = makeServiceWithRepo(repo);
  const result = await service.createUser(baseCreateDto({ accessScope: 'hybrid' as never }), 'caller-1');
  assert.equal(result.accessScope, 'hybrid');
});

test('createUser: accessScope defaults to null when omitted', async () => {
  const repo = new FakeUserRepo();
  const { service } = makeServiceWithRepo(repo);
  const result = await service.createUser(baseCreateDto(), 'caller-1');
  assert.equal(result.accessScope, null);
});

test('updateUser: accessScope can be set, then explicitly cleared back to null', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-2', username: 'u2', accessScope: null }));
  const { service } = makeServiceWithRepo(repo);
  const afterSet = await service.updateUser('user-2', { accessScope: 'field_only' } as never);
  assert.equal(afterSet?.accessScope, 'field_only');
  const afterClear = await service.updateUser('user-2', { accessScope: null } as never);
  assert.equal(afterClear?.accessScope, null);
});

test('CreateUserDto validation: the three real accessScope values pass, an invalid one is rejected', async () => {
  const { validate } = await import('class-validator');
  for (const value of ['field_only', 'office_only', 'hybrid']) {
    const dto = baseCreateDto({ accessScope: value as never });
    const errors = await validate(dto);
    assert.deepEqual(errors.filter((e) => e.property === 'accessScope'), [], `${value} should be a valid accessScope`);
  }
  const badDto = baseCreateDto({ accessScope: 'not_a_real_scope' as never });
  const errors = await validate(badDto);
  assert.ok(errors.some((e) => e.property === 'accessScope'), 'an invalid accessScope value should fail validation');
});

test('UpdateUserDto validation: omitted and explicit null are both valid; an invalid value is rejected', async () => {
  const { validate } = await import('class-validator');
  const omitted = Object.assign(new UpdateUserDto(), {});
  assert.deepEqual((await validate(omitted)).filter((e) => e.property === 'accessScope'), []);
  const explicitNull = Object.assign(new UpdateUserDto(), { accessScope: null });
  assert.deepEqual((await validate(explicitNull)).filter((e) => e.property === 'accessScope'), []);
  const invalid = Object.assign(new UpdateUserDto(), { accessScope: 'not_a_real_scope' });
  const errors = await validate(invalid);
  assert.ok(errors.some((e) => e.property === 'accessScope'));
});

// [decision 3] Profile photo upload/remove -- "one shared service" used
// by both TeamMemberService and UserAccessService (see the identical
// tests in team-members.service.spec.ts for the other half).

test('uploadPhoto: saves the file, writes the storage key to profile, and deletes no prior file (there was none)', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-3', username: 'u3', profile: null }));
  const { service, storage } = makeServiceWithRepo(repo);
  const result = await service.uploadPhoto('user-3', { buffer: Buffer.from('x'), originalname: 'a.png', mimetype: 'image/png' });
  assert.ok(result.profile, 'profile should now be set to the new storage key');
  assert.equal(storage.saved.length, 1);
  assert.equal(storage.saved[0].personId, 'user-3');
  assert.equal(storage.deleted.length, 0, 'nothing to delete -- there was no prior photo');
});

test('uploadPhoto: replacing an existing photo deletes the OLD file (not the new one)', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-4', username: 'u4', profile: 'profile-photo/user-4/old.png' }));
  const { service, storage } = makeServiceWithRepo(repo);
  const result = await service.uploadPhoto('user-4', { buffer: Buffer.from('x'), originalname: 'new.png', mimetype: 'image/png' });
  assert.deepEqual(storage.deleted, ['profile-photo/user-4/old.png']);
  assert.notEqual(result.profile, 'profile-photo/user-4/old.png');
});

test('removePhoto: clears profile to null and deletes the file', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-5', username: 'u5', profile: 'profile-photo/user-5/pic.png' }));
  const { service, storage } = makeServiceWithRepo(repo);
  const result = await service.removePhoto('user-5');
  assert.equal(result.profile, null);
  assert.deepEqual(storage.deleted, ['profile-photo/user-5/pic.png']);
});

test('removePhoto: a person with no photo is a harmless no-op (no delete call made)', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-6', username: 'u6', profile: null }));
  const { service, storage } = makeServiceWithRepo(repo);
  const result = await service.removePhoto('user-6');
  assert.equal(result.profile, null);
  assert.equal(storage.deleted.length, 0);
});

test('uploadPhoto: a missing person is a 404, nothing saved', async () => {
  const repo = new FakeUserRepo();
  const { service, storage } = makeServiceWithRepo(repo);
  await assert.rejects(
    () => service.uploadPhoto('ghost', { buffer: Buffer.from('x'), originalname: 'a.png', mimetype: 'image/png' }),
    NotFoundException,
  );
  assert.equal(storage.saved.length, 0);
});

test('createUser: roleId with an unknown role is rejected (400), no row created', async () => {
  const repo = new FakeUserRepo();
  const { service } = makeServiceWithRepo(repo, { roleExists: false });
  await assert.rejects(() => service.createUser(baseCreateDto({ roleId: 'role-missing' }), 'caller-1'), BadRequestException);
  assert.equal(repo.rows.length, 0, 'no person should have been created when the role check fails first');
});

test('createUser: roleId with a real role writes exactly one user_roles row, assigned_by the caller', async () => {
  const repo = new FakeUserRepo();
  const { service, queryLog } = makeServiceWithRepo(repo, { roleExists: true });
  const result = await service.createUser(baseCreateDto({ roleId: 'role-1' }), 'caller-admin');
  const insertCalls = queryLog.filter((q) => q.sql.includes('INSERT INTO core.user_roles'));
  assert.equal(insertCalls.length, 1);
  assert.deepEqual(insertCalls[0].params, [result.id, 'role-1', 'caller-admin']);
});

test('createUser: duplicate username surfaces as a clean 409', async () => {
  const repo = new FakeUserRepo();
  repo.save = async () => {
    throw fakeUniqueViolation('idx_users_username_lower');
  };
  const { service } = makeServiceWithRepo(repo);
  await assert.rejects(
    () => service.createUser(baseCreateDto(), 'caller-1'),
    (err: unknown) => err instanceof ConflictException && (err as ConflictException).message === 'This username is already taken',
  );
});

test('createUser: duplicate employeeCode surfaces as a clean 409, same message as /team-members', async () => {
  const repo = new FakeUserRepo();
  repo.save = async () => {
    throw fakeUniqueViolation('idx_users_employee_code');
  };
  const { service } = makeServiceWithRepo(repo);
  await assert.rejects(
    () => service.createUser(baseCreateDto({ employeeCode: 42 }), 'caller-1'),
    (err: unknown) => err instanceof ConflictException && (err as ConflictException).message === 'This employee code is already used by another employee',
  );
});

test('updateUser: HR fields are patched (and employeeCode cleared with explicit null)', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-1', username: 'u1', employeeCode: 99, department: 'Clerical' }));
  const { service } = makeServiceWithRepo(repo);
  const dto = Object.assign(new UpdateUserDto(), { department: 'Operations', employeeCode: null });
  const result = await service.updateUser('user-1', dto);
  assert.equal(result?.department, 'Operations');
  assert.equal(result?.employeeCode, null, 'explicit null clears a previously-set code');
});

test('updateUser: username can change (409 on duplicate)', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-1', username: 'u1' }));
  repo.update = async () => {
    throw fakeUniqueViolation('idx_users_username_lower');
  };
  const { service } = makeServiceWithRepo(repo);
  await assert.rejects(() => service.updateUser('user-1', Object.assign(new UpdateUserDto(), { username: 'taken' })), ConflictException);
});

test('updateUser: duplicate employeeCode surfaces as a clean 409', async () => {
  const repo = new FakeUserRepo();
  repo.rows.push(Object.assign(new User(), { id: 'user-1', username: 'u1' }));
  repo.update = async () => {
    throw fakeUniqueViolation('idx_users_employee_code');
  };
  const { service } = makeServiceWithRepo(repo);
  await assert.rejects(() => service.updateUser('user-1', Object.assign(new UpdateUserDto(), { employeeCode: 7 })), ConflictException);
});
