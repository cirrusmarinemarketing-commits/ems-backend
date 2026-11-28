"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const user_access_service_1 = require("./user-access.service");
const user_entity_1 = require("./entities/user.entity");
const create_user_dto_1 = require("./dto/create-user.dto");
const update_user_dto_1 = require("./dto/update-user.dto");
const create_team_member_dto_1 = require("../team-members/dto/create-team-member.dto");
class FakeUserRepo {
    constructor() {
        this.rows = [];
    }
    create(partial) {
        return Object.assign(new user_entity_1.User(), partial);
    }
    async save(entity) {
        if (!entity.id)
            entity.id = `fake-${this.rows.length + 1}`;
        this.rows.push(entity);
        return entity;
    }
    async findOne(opts) {
        return (this.rows.find((r) => Object.entries(opts.where).every(([k, v]) => r[k] === v)) ?? null);
    }
    async update(where, patch) {
        const row = this.rows.find((r) => r.id === where.id);
        if (row)
            Object.assign(row, patch);
    }
}
// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] Same minimal fake as team-members.service.spec.ts's
// own copy -- standing in for StorageService's public surface.
class FakeStorageService {
    constructor() {
        this.saved = [];
        this.deleted = [];
        this.counter = 0;
    }
    async saveUpload(category, personId) {
        this.saved.push({ category, personId });
        return { storageKey: `${category}/${personId}/fake-${++this.counter}.png` };
    }
    async delete(key) {
        this.deleted.push(key);
    }
}
function fakeUniqueViolation(constraint) {
    const err = new typeorm_1.QueryFailedError('', [], new Error('duplicate key value violates unique constraint'));
    Object.assign(err, { code: '23505', constraint });
    return err;
}
function makeFakeQuery(opts) {
    const queryLog = [];
    const query = async (sql, params = []) => {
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
function makeServiceWithRepo(repo, opts = {}) {
    const { query: baseQuery, queryLog } = makeFakeQuery(opts);
    const storage = new FakeStorageService();
    const query = async (sql, params = []) => {
        if (sql.includes('SELECT profile FROM core.users')) {
            const row = repo.rows.find((r) => r.id === params[0]);
            return row ? [{ profile: row.profile }] : [];
        }
        if (sql.includes('UPDATE core.users SET profile = NULL')) {
            const row = repo.rows.find((r) => r.id === params[0]);
            if (row)
                row.profile = null;
            return [];
        }
        if (sql.includes('UPDATE core.users SET profile =')) {
            const row = repo.rows.find((r) => r.id === params[1]);
            if (row)
                row.profile = params[0];
            return [];
        }
        return baseQuery(sql, params);
    };
    const manager = { query, getRepository: () => repo };
    const dataSource = {
        manager,
        query,
        transaction: async (cb) => cb(manager),
    };
    return {
        service: new user_access_service_1.UserAccessService(repo, dataSource, storage),
        queryLog,
        storage,
    };
}
function makeServiceForRemove(opts) {
    const usersTable = opts.usersTable ?? new Set(['target-1']);
    const repo = new FakeUserRepo();
    for (const id of usersTable)
        repo.rows.push(Object.assign(new user_entity_1.User(), { id }));
    const queryLog = [];
    const query = async (sql, params = []) => {
        queryLog.push({ sql, params });
        if (sql.includes('core.user_roles ur') && sql.includes('core.roles r'))
            return [];
        if (sql.includes('pg_constraint'))
            return opts.historyRows ?? [];
        if (sql.includes('SELECT count(*)::int')) {
            const key = sql.match(/"([a-z_]+)"\."([a-z_]+)"\s+WHERE\s+"([a-z_]+)"/)?.slice(1).join('.') ?? '';
            return [{ count: opts.historyCounts?.[key] ?? 0 }];
        }
        if (sql.includes('DELETE FROM core.users')) {
            usersTable.delete(params[0]);
            repo.rows = repo.rows.filter((r) => r.id !== params[0]);
            return [];
        }
        return [];
    };
    const manager = { query };
    const dataSource = { query, manager, transaction: async (cb) => cb(manager) };
    const storage = new FakeStorageService();
    return {
        service: new user_access_service_1.UserAccessService(repo, dataSource, storage),
        queryLog,
        usersTable,
    };
}
// ---- removeUser(): self-delete / not-found / history / no-history (no more kind gate) ----
(0, node_test_1.test)('removeUser: caller deleting their own row is rejected (400) before any query runs', async () => {
    const { service, queryLog } = makeServiceForRemove({ usersTable: new Set(['caller-1']) });
    await strict_1.default.rejects(() => service.removeUser('caller-1', 'caller-1'), common_1.BadRequestException);
    strict_1.default.equal(queryLog.length, 0, 'no query should run once the self-delete check fails');
});
(0, node_test_1.test)('removeUser: a target that does not exist is 404', async () => {
    const { service } = makeServiceForRemove({ usersTable: new Set() });
    await strict_1.default.rejects(() => service.removeUser('missing-1', 'caller-1'), common_1.NotFoundException);
});
(0, node_test_1.test)('removeUser: an employee (every row is eligible now) deletes the same as any other person', async () => {
    const { service, usersTable } = makeServiceForRemove({
        usersTable: new Set(['target-1']),
        historyRows: [],
    });
    await service.removeUser('target-1', 'caller-1');
    strict_1.default.ok(!usersTable.has('target-1'), 'the row itself must be gone -- no kind restriction any more');
});
(0, node_test_1.test)('removeUser: real history blocks the delete (409), nothing changed', async () => {
    const { service, usersTable } = makeServiceForRemove({
        usersTable: new Set(['target-1']),
        historyRows: [{ table_schema: 'hr', table_name: 'attendance_records', column_name: 'employee_id' }],
        historyCounts: { 'hr.attendance_records.employee_id': 1 },
    });
    await strict_1.default.rejects(() => service.removeUser('target-1', 'caller-1'), common_1.ConflictException);
    strict_1.default.ok(usersTable.has('target-1'), 'the row itself must still be present');
});
(0, node_test_1.test)('removeUser: no history -- row and own user_roles/notifications rows are gone', async () => {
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
    strict_1.default.ok(!usersTable.has('target-1'), 'the row itself must be gone');
    const ownRowDeletes = queryLog.filter((q) => q.sql.includes('DELETE FROM') &&
        (q.sql.includes('"user_roles"') || q.sql.includes('"notifications"') || q.sql.includes('"notification_preferences"')));
    strict_1.default.equal(ownRowDeletes.length, 3, 'all three own-row exclusion deletes should have run');
});
(0, node_test_1.test)("removeUser: core.user_roles.assigned_by (acting on someone ELSE's row) is NOT excluded -- still counts as history", async () => {
    const { service } = makeServiceForRemove({
        usersTable: new Set(['target-1']),
        historyRows: [{ table_schema: 'core', table_name: 'user_roles', column_name: 'assigned_by' }],
        historyCounts: { 'core.user_roles.assigned_by': 1 },
    });
    await strict_1.default.rejects(() => service.removeUser('target-1', 'caller-1'), common_1.ConflictException);
});
// ---- createUser()/updateUser(): username+password required; HR fields; roleId ----
function baseCreateDto(overrides = {}) {
    return Object.assign(new create_user_dto_1.CreateUserDto(), {
        name: 'New Person',
        username: 'newperson',
        password: 'password123',
        ...overrides,
    });
}
(0, node_test_1.test)('createUser: saves the HR fields (department, employeeCode, ...) on a person', async () => {
    const repo = new FakeUserRepo();
    const { service } = makeServiceWithRepo(repo);
    const dto = baseCreateDto({
        email: 'new.login@example.com',
        department: 'Finance',
        address: '1 Main St',
        city: 'Bangkok',
        country: 'Thailand',
        employmentType: create_team_member_dto_1.EmploymentType.FULL_TIME,
        startDate: '2026-01-01',
        employeeCode: 42,
    });
    const result = await service.createUser(dto, 'caller-1');
    strict_1.default.equal(result.department, 'Finance');
    strict_1.default.equal(result.address, '1 Main St');
    strict_1.default.equal(result.city, 'Bangkok');
    strict_1.default.equal(result.country, 'Thailand');
    strict_1.default.equal(result.employmentType, 'full_time');
    strict_1.default.equal(result.startDate, '2026-01-01');
    strict_1.default.equal(result.employeeCode, 42);
    strict_1.default.equal(result.externalSubject, null, 'decision 8 -- nothing sets externalSubject any more');
});
(0, node_test_1.test)('createUser: HR fields all default to null when omitted -- a person with no HR data at all', async () => {
    const repo = new FakeUserRepo();
    const { service } = makeServiceWithRepo(repo);
    const result = await service.createUser(baseCreateDto(), 'caller-1');
    strict_1.default.equal(result.department, null);
    strict_1.default.equal(result.employeeCode, null);
});
// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] "Unit tests ... for ... DTO validation of
// accessScope" (rule 3) + decision 2's "all responses include accessScope".
(0, node_test_1.test)('createUser: accessScope is saved on create (one of the three values)', async () => {
    const repo = new FakeUserRepo();
    const { service } = makeServiceWithRepo(repo);
    const result = await service.createUser(baseCreateDto({ accessScope: 'hybrid' }), 'caller-1');
    strict_1.default.equal(result.accessScope, 'hybrid');
});
(0, node_test_1.test)('createUser: accessScope defaults to null when omitted', async () => {
    const repo = new FakeUserRepo();
    const { service } = makeServiceWithRepo(repo);
    const result = await service.createUser(baseCreateDto(), 'caller-1');
    strict_1.default.equal(result.accessScope, null);
});
(0, node_test_1.test)('updateUser: accessScope can be set, then explicitly cleared back to null', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-2', username: 'u2', accessScope: null }));
    const { service } = makeServiceWithRepo(repo);
    const afterSet = await service.updateUser('user-2', { accessScope: 'field_only' });
    strict_1.default.equal(afterSet?.accessScope, 'field_only');
    const afterClear = await service.updateUser('user-2', { accessScope: null });
    strict_1.default.equal(afterClear?.accessScope, null);
});
(0, node_test_1.test)('CreateUserDto validation: the three real accessScope values pass, an invalid one is rejected', async () => {
    const { validate } = await Promise.resolve().then(() => __importStar(require('class-validator')));
    for (const value of ['field_only', 'office_only', 'hybrid']) {
        const dto = baseCreateDto({ accessScope: value });
        const errors = await validate(dto);
        strict_1.default.deepEqual(errors.filter((e) => e.property === 'accessScope'), [], `${value} should be a valid accessScope`);
    }
    const badDto = baseCreateDto({ accessScope: 'not_a_real_scope' });
    const errors = await validate(badDto);
    strict_1.default.ok(errors.some((e) => e.property === 'accessScope'), 'an invalid accessScope value should fail validation');
});
(0, node_test_1.test)('UpdateUserDto validation: omitted and explicit null are both valid; an invalid value is rejected', async () => {
    const { validate } = await Promise.resolve().then(() => __importStar(require('class-validator')));
    const omitted = Object.assign(new update_user_dto_1.UpdateUserDto(), {});
    strict_1.default.deepEqual((await validate(omitted)).filter((e) => e.property === 'accessScope'), []);
    const explicitNull = Object.assign(new update_user_dto_1.UpdateUserDto(), { accessScope: null });
    strict_1.default.deepEqual((await validate(explicitNull)).filter((e) => e.property === 'accessScope'), []);
    const invalid = Object.assign(new update_user_dto_1.UpdateUserDto(), { accessScope: 'not_a_real_scope' });
    const errors = await validate(invalid);
    strict_1.default.ok(errors.some((e) => e.property === 'accessScope'));
});
// [decision 3] Profile photo upload/remove -- "one shared service" used
// by both TeamMemberService and UserAccessService (see the identical
// tests in team-members.service.spec.ts for the other half).
(0, node_test_1.test)('uploadPhoto: saves the file, writes the storage key to profile, and deletes no prior file (there was none)', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-3', username: 'u3', profile: null }));
    const { service, storage } = makeServiceWithRepo(repo);
    const result = await service.uploadPhoto('user-3', { buffer: Buffer.from('x'), originalname: 'a.png', mimetype: 'image/png' });
    strict_1.default.ok(result.profile, 'profile should now be set to the new storage key');
    strict_1.default.equal(storage.saved.length, 1);
    strict_1.default.equal(storage.saved[0].personId, 'user-3');
    strict_1.default.equal(storage.deleted.length, 0, 'nothing to delete -- there was no prior photo');
});
(0, node_test_1.test)('uploadPhoto: replacing an existing photo deletes the OLD file (not the new one)', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-4', username: 'u4', profile: 'profile-photo/user-4/old.png' }));
    const { service, storage } = makeServiceWithRepo(repo);
    const result = await service.uploadPhoto('user-4', { buffer: Buffer.from('x'), originalname: 'new.png', mimetype: 'image/png' });
    strict_1.default.deepEqual(storage.deleted, ['profile-photo/user-4/old.png']);
    strict_1.default.notEqual(result.profile, 'profile-photo/user-4/old.png');
});
(0, node_test_1.test)('removePhoto: clears profile to null and deletes the file', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-5', username: 'u5', profile: 'profile-photo/user-5/pic.png' }));
    const { service, storage } = makeServiceWithRepo(repo);
    const result = await service.removePhoto('user-5');
    strict_1.default.equal(result.profile, null);
    strict_1.default.deepEqual(storage.deleted, ['profile-photo/user-5/pic.png']);
});
(0, node_test_1.test)('removePhoto: a person with no photo is a harmless no-op (no delete call made)', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-6', username: 'u6', profile: null }));
    const { service, storage } = makeServiceWithRepo(repo);
    const result = await service.removePhoto('user-6');
    strict_1.default.equal(result.profile, null);
    strict_1.default.equal(storage.deleted.length, 0);
});
(0, node_test_1.test)('uploadPhoto: a missing person is a 404, nothing saved', async () => {
    const repo = new FakeUserRepo();
    const { service, storage } = makeServiceWithRepo(repo);
    await strict_1.default.rejects(() => service.uploadPhoto('ghost', { buffer: Buffer.from('x'), originalname: 'a.png', mimetype: 'image/png' }), common_1.NotFoundException);
    strict_1.default.equal(storage.saved.length, 0);
});
(0, node_test_1.test)('createUser: roleId with an unknown role is rejected (400), no row created', async () => {
    const repo = new FakeUserRepo();
    const { service } = makeServiceWithRepo(repo, { roleExists: false });
    await strict_1.default.rejects(() => service.createUser(baseCreateDto({ roleId: 'role-missing' }), 'caller-1'), common_1.BadRequestException);
    strict_1.default.equal(repo.rows.length, 0, 'no person should have been created when the role check fails first');
});
(0, node_test_1.test)('createUser: roleId with a real role writes exactly one user_roles row, assigned_by the caller', async () => {
    const repo = new FakeUserRepo();
    const { service, queryLog } = makeServiceWithRepo(repo, { roleExists: true });
    const result = await service.createUser(baseCreateDto({ roleId: 'role-1' }), 'caller-admin');
    const insertCalls = queryLog.filter((q) => q.sql.includes('INSERT INTO core.user_roles'));
    strict_1.default.equal(insertCalls.length, 1);
    strict_1.default.deepEqual(insertCalls[0].params, [result.id, 'role-1', 'caller-admin']);
});
(0, node_test_1.test)('createUser: duplicate username surfaces as a clean 409', async () => {
    const repo = new FakeUserRepo();
    repo.save = async () => {
        throw fakeUniqueViolation('idx_users_username_lower');
    };
    const { service } = makeServiceWithRepo(repo);
    await strict_1.default.rejects(() => service.createUser(baseCreateDto(), 'caller-1'), (err) => err instanceof common_1.ConflictException && err.message === 'This username is already taken');
});
(0, node_test_1.test)('createUser: duplicate employeeCode surfaces as a clean 409, same message as /team-members', async () => {
    const repo = new FakeUserRepo();
    repo.save = async () => {
        throw fakeUniqueViolation('idx_users_employee_code');
    };
    const { service } = makeServiceWithRepo(repo);
    await strict_1.default.rejects(() => service.createUser(baseCreateDto({ employeeCode: 42 }), 'caller-1'), (err) => err instanceof common_1.ConflictException && err.message === 'This employee code is already used by another employee');
});
(0, node_test_1.test)('updateUser: HR fields are patched (and employeeCode cleared with explicit null)', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-1', username: 'u1', employeeCode: 99, department: 'Clerical' }));
    const { service } = makeServiceWithRepo(repo);
    const dto = Object.assign(new update_user_dto_1.UpdateUserDto(), { department: 'Operations', employeeCode: null });
    const result = await service.updateUser('user-1', dto);
    strict_1.default.equal(result?.department, 'Operations');
    strict_1.default.equal(result?.employeeCode, null, 'explicit null clears a previously-set code');
});
(0, node_test_1.test)('updateUser: username can change (409 on duplicate)', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-1', username: 'u1' }));
    repo.update = async () => {
        throw fakeUniqueViolation('idx_users_username_lower');
    };
    const { service } = makeServiceWithRepo(repo);
    await strict_1.default.rejects(() => service.updateUser('user-1', Object.assign(new update_user_dto_1.UpdateUserDto(), { username: 'taken' })), common_1.ConflictException);
});
(0, node_test_1.test)('updateUser: duplicate employeeCode surfaces as a clean 409', async () => {
    const repo = new FakeUserRepo();
    repo.rows.push(Object.assign(new user_entity_1.User(), { id: 'user-1', username: 'u1' }));
    repo.update = async () => {
        throw fakeUniqueViolation('idx_users_employee_code');
    };
    const { service } = makeServiceWithRepo(repo);
    await strict_1.default.rejects(() => service.updateUser('user-1', Object.assign(new update_user_dto_1.UpdateUserDto(), { employeeCode: 7 })), common_1.ConflictException);
});
