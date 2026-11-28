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
const team_members_service_1 = require("./team-members.service");
const team_member_entity_1 = require("./entities/team-member.entity");
const create_team_member_dto_1 = require("./dto/create-team-member.dto");
const update_team_member_dto_1 = require("./dto/update-team-member.dto");
// [Adapt ems-backend to the new core.users schema, claude_prompt.txt] Rule
// 3: "unit tests with mocked repositories for the changed service logic" --
// matching this repo's one existing test convention (node:test, plain
// fixtures, no mocking library, no Nest DI container) rather than inventing
// a new one. Rewritten in full: the old case-1/case-2/case-3 create
// branching, canLogin/isEmployee/userId/newUserAccount concepts, and
// status/role/notes/accessScope fields are all gone (decisions 2/4/6) --
// every test below reflects the simplified "every create is a real person
// with real credentials" shape.
function makePersonRow(overrides = {}) {
    const row = Object.assign(new team_member_entity_1.TeamMember(), {
        id: 'person-1',
        name: 'Test Person',
        username: 'testperson',
        department: 'Field',
        email: null,
        phone: null,
        address: null,
        city: null,
        country: null,
        employmentType: 'full_time',
        startDate: null,
        profile: null,
        isTechnician: false,
        isActive: true,
        externalSubject: null,
        passwordHash: null,
        employeeCode: null,
        createdAt: new Date(),
        updatedAt: new Date(),
    });
    return Object.assign(row, overrides);
}
class FakeTeamMemberRepo {
    constructor() {
        this.rows = [];
    }
    create(partial) {
        return Object.assign(new team_member_entity_1.TeamMember(), partial);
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
    find(opts = {}) {
        return Promise.resolve([...this.rows]);
    }
    async update(where, patch) {
        const row = this.rows.find((r) => r.id === where.id);
        if (row)
            Object.assign(row, patch);
    }
    async delete(where) {
        this.rows = this.rows.filter((r) => r.id !== where.id);
    }
}
// Fakes a Postgres unique-violation the way TypeORM's QueryFailedError
// carries it: `.constraint` sitting directly on the error object.
function fakeUniqueViolation(constraint) {
    const err = new typeorm_1.QueryFailedError('', [], new Error('duplicate key value violates unique constraint'));
    Object.assign(err, { code: '23505', constraint });
    return err;
}
// One fake manager/DataSource pair shared by create/update/remove tests.
// `query()` is a dumb router keyed on substrings of the SQL -- enough to
// drive each test's specific scenario (role exists or not, history found
// or not, no one holds the Technician role in these fakes) without a real
// catalog.
function makeFakeDataSource(repo, opts = {}) {
    const queryLog = [];
    const manager = {
        getRepository: () => repo,
        query: async (sql, params = []) => {
            queryLog.push({ sql, params });
            if (sql.includes('FROM core.roles')) {
                return opts.roleExists === false ? [] : [{ id: params[0] }];
            }
            // attachIsTechnician's own join -- no row in these fakes holds the
            // Technician role unless a test cares to check otherwise.
            if (sql.includes('core.user_roles ur') && sql.includes('core.roles r')) {
                return [];
            }
            // assertEmailAvailable/assertUsernameAvailable's own raw-SQL
            // pre-checks -- simulated against the fake repo's own rows (there is
            // no real core.user_accounts/core.user_profiles table backing these
            // fakes). claude_prompt.txt ("update the backend code so it matches
            // this schema"): both queries now select `user_id` (the real column
            // name on both tables), not `id` -- the row shape returned here must
            // match, since the real code now reads `.user_id` off these rows.
            if (sql.includes('lower(username) = lower(')) {
                const [username] = params;
                return repo.rows.filter((r) => r.username?.toLowerCase() === username.toLowerCase()).map((r) => ({ user_id: r.id }));
            }
            if (sql.includes('lower(email) = lower(')) {
                const [email] = params;
                return repo.rows.filter((r) => r.email?.toLowerCase() === email.toLowerCase()).map((r) => ({ user_id: r.id }));
            }
            if (sql.includes('pg_constraint')) {
                return opts.historyRows ?? [];
            }
            if (sql.includes('SELECT count(*)::int')) {
                const key = sql.match(/"([a-z_]+)"\."([a-z_]+)"\s+WHERE\s+"([a-z_]+)"/)?.slice(1).join('.') ?? '';
                return [{ count: opts.historyCounts?.[key] ?? 0 }];
            }
            // deleteUserWithNoHistory's own final statement -- common/
            // user-deletion.util.ts, shared with UserAccessService.removeUser.
            if (sql.includes('DELETE FROM core.users')) {
                repo.rows = repo.rows.filter((r) => r.id !== params[0]);
                return [];
            }
            // common/profile-photo.util.ts's own raw queries, against the same
            // fake repo (there is no real core.users table backing these fakes).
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
            // INSERT/DELETE into core.user_roles, notifications, etc. -- no return value needed.
            return [];
        },
    };
    const dataSource = {
        manager,
        query: manager.query,
        transaction: async (cb) => cb(manager),
    };
    return { dataSource, manager, queryLog };
}
// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] A minimal fake standing in for StorageService's own
// public surface, tracking calls so a test can assert on them (e.g. "the
// old file got deleted") without a real filesystem.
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
function makeService(repo, dataSource, storage = new FakeStorageService()) {
    return new team_members_service_1.TeamMemberService(repo, dataSource, storage);
}
function baseCreateDto(overrides = {}) {
    return Object.assign(new create_team_member_dto_1.CreateTeamMemberDto(), {
        name: 'A',
        username: 'newperson',
        password: 'password123',
        createdBy: 'caller-1',
        ...overrides,
    });
}
// ---- create(): simplified shape -- no more case branching ----
(0, node_test_1.test)('create: minimal (name+username+password only) succeeds, no HR fields required', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    const result = await service.create(baseCreateDto(), 'caller-1');
    strict_1.default.equal(result.name, 'A');
    strict_1.default.equal(result.username, 'newperson');
    strict_1.default.equal(result.isActive, true);
    strict_1.default.equal(result.externalSubject, null, 'decision 8 -- nothing sets externalSubject any more');
});
// [Restore access_scope, make it editable, add profile photo upload,
// claude_prompt.txt] "Unit tests ... for the restored guard behaviour;
// DTO validation of accessScope" (rule 3) + decision 2's "all responses
// include accessScope".
(0, node_test_1.test)('create: accessScope is saved on create (one of the three values)', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    const result = await service.create(baseCreateDto({ accessScope: 'office_only' }), 'caller-1');
    strict_1.default.equal(result.accessScope, 'office_only');
});
(0, node_test_1.test)('create: accessScope defaults to null when omitted', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    const result = await service.create(baseCreateDto(), 'caller-1');
    strict_1.default.equal(result.accessScope, null);
});
(0, node_test_1.test)('update: accessScope can be set, then explicitly cleared back to null', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'person-2', accessScope: null }));
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    const afterSet = await service.update('person-2', { accessScope: 'hybrid' });
    strict_1.default.equal(afterSet?.accessScope, 'hybrid');
    const afterClear = await service.update('person-2', { accessScope: null });
    strict_1.default.equal(afterClear?.accessScope, null);
});
(0, node_test_1.test)('CreateTeamMemberDto validation: the three real accessScope values pass, an invalid one is rejected', async () => {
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
(0, node_test_1.test)('UpdateTeamMemberDto validation: omitted and explicit null are both valid; an invalid value is rejected', async () => {
    const { UpdateTeamMemberDto } = await Promise.resolve().then(() => __importStar(require('./dto/update-team-member.dto')));
    const { validate } = await Promise.resolve().then(() => __importStar(require('class-validator')));
    const omitted = Object.assign(new UpdateTeamMemberDto(), {});
    strict_1.default.deepEqual((await validate(omitted)).filter((e) => e.property === 'accessScope'), []);
    const explicitNull = Object.assign(new UpdateTeamMemberDto(), { accessScope: null });
    strict_1.default.deepEqual((await validate(explicitNull)).filter((e) => e.property === 'accessScope'), []);
    const invalid = Object.assign(new UpdateTeamMemberDto(), { accessScope: 'not_a_real_scope' });
    const errors = await validate(invalid);
    strict_1.default.ok(errors.some((e) => e.property === 'accessScope'));
});
// [decision 3] Profile photo upload/remove -- "one shared service" used
// by both TeamMemberService and UserAccessService (see the identical
// tests in user-access.service.spec.ts for the other half).
(0, node_test_1.test)('uploadPhoto: saves the file, writes the storage key to profile, and deletes no prior file (there was none)', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'person-3', profile: null }));
    const { dataSource } = makeFakeDataSource(repo);
    const storage = new FakeStorageService();
    const service = makeService(repo, dataSource, storage);
    const result = await service.uploadPhoto('person-3', { buffer: Buffer.from('x'), originalname: 'a.png', mimetype: 'image/png' });
    strict_1.default.ok(result.profile, 'profile should now be set to the new storage key');
    strict_1.default.equal(storage.saved.length, 1);
    strict_1.default.equal(storage.saved[0].personId, 'person-3');
    strict_1.default.equal(storage.deleted.length, 0, 'nothing to delete -- there was no prior photo');
});
(0, node_test_1.test)('uploadPhoto: replacing an existing photo deletes the OLD file (not the new one)', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'person-4', profile: 'profile-photo/person-4/old.png' }));
    const { dataSource } = makeFakeDataSource(repo);
    const storage = new FakeStorageService();
    const service = makeService(repo, dataSource, storage);
    const result = await service.uploadPhoto('person-4', { buffer: Buffer.from('x'), originalname: 'new.png', mimetype: 'image/png' });
    strict_1.default.deepEqual(storage.deleted, ['profile-photo/person-4/old.png']);
    strict_1.default.notEqual(result.profile, 'profile-photo/person-4/old.png');
});
(0, node_test_1.test)('removePhoto: clears profile to null and deletes the file', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'person-5', profile: 'profile-photo/person-5/pic.png' }));
    const { dataSource } = makeFakeDataSource(repo);
    const storage = new FakeStorageService();
    const service = makeService(repo, dataSource, storage);
    const result = await service.removePhoto('person-5');
    strict_1.default.equal(result.profile, null);
    strict_1.default.deepEqual(storage.deleted, ['profile-photo/person-5/pic.png']);
});
(0, node_test_1.test)('removePhoto: a person with no photo is a harmless no-op (no delete call made)', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'person-6', profile: null }));
    const { dataSource } = makeFakeDataSource(repo);
    const storage = new FakeStorageService();
    const service = makeService(repo, dataSource, storage);
    const result = await service.removePhoto('person-6');
    strict_1.default.equal(result.profile, null);
    strict_1.default.equal(storage.deleted.length, 0);
});
(0, node_test_1.test)('uploadPhoto: a missing person is a 404, nothing saved', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource } = makeFakeDataSource(repo);
    const storage = new FakeStorageService();
    const service = makeService(repo, dataSource, storage);
    await strict_1.default.rejects(() => service.uploadPhoto('ghost', { buffer: Buffer.from('x'), originalname: 'a.png', mimetype: 'image/png' }), common_1.NotFoundException);
    strict_1.default.equal(storage.saved.length, 0);
});
(0, node_test_1.test)('create: roleId with an unknown role is rejected (400), no row created', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource } = makeFakeDataSource(repo, { roleExists: false });
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.create(baseCreateDto({ roleId: 'role-missing' }), 'caller-1'), common_1.BadRequestException);
    strict_1.default.equal(repo.rows.length, 0, 'no person should have been created when the role check fails first');
});
(0, node_test_1.test)('create: roleId with a real role writes exactly one user_roles row, assigned_by the caller', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource, queryLog } = makeFakeDataSource(repo, { roleExists: true });
    const service = makeService(repo, dataSource);
    const result = await service.create(baseCreateDto({ roleId: 'role-1' }), 'caller-admin');
    const insertCalls = queryLog.filter((q) => q.sql.includes('INSERT INTO core.user_roles'));
    strict_1.default.equal(insertCalls.length, 1);
    strict_1.default.deepEqual(insertCalls[0].params, [result.id, 'role-1', 'caller-admin']);
});
(0, node_test_1.test)('create: no roleId writes no user_roles row at all', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource, queryLog } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await service.create(baseCreateDto(), 'caller-1');
    strict_1.default.equal(queryLog.filter((q) => q.sql.includes('INSERT INTO core.user_roles')).length, 0);
});
(0, node_test_1.test)('create: duplicate username surfaces as a clean 409', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'existing-1', username: 'taken' }));
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.create(baseCreateDto({ username: 'taken' }), 'caller-1'), common_1.ConflictException);
});
(0, node_test_1.test)('create: duplicate employeeCode surfaces as a clean 409, not the raw Postgres message', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.save = async () => {
        throw fakeUniqueViolation('idx_users_employee_code');
    };
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.create(baseCreateDto({ employeeCode: 42 }), 'caller-1'), (err) => err instanceof common_1.ConflictException && !/duplicate key value/.test(err.message));
});
// ---- update(): username change + employeeCode conflict (no more detach-login) ----
(0, node_test_1.test)('update: username can change (409 on duplicate)', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow());
    repo.rows.push(makePersonRow({ id: 'other-1', username: 'taken' }));
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.update('person-1', Object.assign(new update_team_member_dto_1.UpdateTeamMemberDto(), { username: 'taken' })), common_1.ConflictException);
});
(0, node_test_1.test)('update: password, when given, is rehashed; when omitted, left untouched', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ passwordHash: 'old-hash' }));
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await service.update('person-1', Object.assign(new update_team_member_dto_1.UpdateTeamMemberDto(), { name: 'New Name' }));
    strict_1.default.equal(repo.rows[0].passwordHash, 'old-hash', 'omitted password must not touch the existing hash');
    await service.update('person-1', Object.assign(new update_team_member_dto_1.UpdateTeamMemberDto(), { password: 'newpassword123' }));
    strict_1.default.notEqual(repo.rows[0].passwordHash, 'old-hash', 'a given password must be rehashed');
});
(0, node_test_1.test)('update: employeeCode cleared with explicit null', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ employeeCode: 99 }));
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    const result = await service.update('person-1', Object.assign(new update_team_member_dto_1.UpdateTeamMemberDto(), { employeeCode: null }));
    strict_1.default.equal(result?.employeeCode, null);
});
(0, node_test_1.test)('update: duplicate employeeCode surfaces as a clean 409', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow());
    repo.update = async () => {
        throw fakeUniqueViolation('idx_users_employee_code');
    };
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.update('person-1', Object.assign(new update_team_member_dto_1.UpdateTeamMemberDto(), { employeeCode: 7 })), common_1.ConflictException);
});
(0, node_test_1.test)('update: isActive can be flipped directly (replaces the old status field)', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ isActive: true }));
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    const result = await service.update('person-1', Object.assign(new update_team_member_dto_1.UpdateTeamMemberDto(), { isActive: false }));
    strict_1.default.equal(result?.isActive, false);
});
// ---- remove(): self-delete / not-found / history / no-history (no more is_employee gate) ----
(0, node_test_1.test)('remove: caller deleting their own row is rejected (400) before any query runs', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource, queryLog } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.remove('caller-1', 'caller-1'), common_1.BadRequestException);
    strict_1.default.equal(queryLog.length, 0);
});
(0, node_test_1.test)('remove: a target that does not exist is 404', async () => {
    const repo = new FakeTeamMemberRepo();
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.remove('missing-1', 'caller-1'), common_1.NotFoundException);
});
(0, node_test_1.test)('remove: real history blocks the delete (409), nothing changed', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow());
    const { dataSource, queryLog } = makeFakeDataSource(repo, {
        historyRows: [{ table_schema: 'hr', table_name: 'clock_attendance', column_name: 'user_id' }],
        historyCounts: { 'hr.clock_attendance.user_id': 3 },
    });
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.remove('person-1', 'caller-1'), common_1.ConflictException);
    strict_1.default.equal(repo.rows.length, 1, 'the row must still be there');
    strict_1.default.equal(queryLog.filter((q) => q.sql.includes('DELETE FROM')).length, 0, 'no delete should have been attempted once history was found');
});
(0, node_test_1.test)('remove: no history -- row and own user_roles/notifications rows are gone', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow());
    const { dataSource, queryLog } = makeFakeDataSource(repo, {
        historyRows: [
            { table_schema: 'core', table_name: 'user_roles', column_name: 'user_id' }, // excluded -- own rows
            { table_schema: 'hr', table_name: 'clock_attendance', column_name: 'user_id' }, // real, but zero rows this time
        ],
        historyCounts: { 'hr.clock_attendance.user_id': 0 },
    });
    const service = makeService(repo, dataSource);
    await service.remove('person-1', 'caller-1');
    strict_1.default.equal(repo.rows.length, 0, 'the row itself must be gone');
    const ownRowDeletes = queryLog.filter((q) => q.sql.includes('DELETE FROM "core"."user_roles"') || q.sql.includes('DELETE FROM "core"."notifications"') || q.sql.includes('DELETE FROM "core"."notification_preferences"'));
    strict_1.default.equal(ownRowDeletes.length, 3, 'all three own-row tables get their cleanup delete, even when only one was in this test\'s fk list');
});
(0, node_test_1.test)("remove: core.user_roles.assigned_by (acting on someone ELSE's row) is NOT excluded -- still counts as history", async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow());
    const { dataSource } = makeFakeDataSource(repo, {
        historyRows: [{ table_schema: 'core', table_name: 'user_roles', column_name: 'assigned_by' }],
        historyCounts: { 'core.user_roles.assigned_by': 1 },
    });
    const service = makeService(repo, dataSource);
    await strict_1.default.rejects(() => service.remove('person-1', 'caller-1'), common_1.ConflictException);
});
// ---- isTechnician: computed, not a stored input ----
(0, node_test_1.test)('findOne: isTechnician is computed true when the person holds the Technician role', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'tech-1' }));
    const { dataSource } = makeFakeDataSource(repo);
    // Override the role-join query just for this test to report tech-1 as a technician.
    const technicianQuery = async (sql) => {
        if (sql.includes('core.user_roles ur') && sql.includes('core.roles r')) {
            return [{ user_id: 'tech-1' }];
        }
        return [];
    };
    dataSource.manager.query = technicianQuery;
    dataSource.query = dataSource.manager.query;
    const service = makeService(repo, dataSource);
    const result = await service.findOne('tech-1');
    strict_1.default.equal(result?.isTechnician, true);
});
(0, node_test_1.test)('findOne: isTechnician is computed false when the person holds no role at all', async () => {
    const repo = new FakeTeamMemberRepo();
    repo.rows.push(makePersonRow({ id: 'nontech-1' }));
    const { dataSource } = makeFakeDataSource(repo);
    const service = makeService(repo, dataSource);
    const result = await service.findOne('nontech-1');
    strict_1.default.equal(result?.isTechnician, false);
});
