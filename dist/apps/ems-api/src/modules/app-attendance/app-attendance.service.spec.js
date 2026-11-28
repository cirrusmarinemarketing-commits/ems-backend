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
const app_attendance_service_1 = require("./app-attendance.service");
// claude_prompt.txt (v140 -- Implement Self-Service My Scans API;
// v143 -- Backend API Integration: Work Date Filtering & Overtime
// Exposure): this repo's existing node:test convention -- a plain fake
// repository that records every `FindManyOptions` passed to `.find()`,
// no real database connection, no mocking library (same shape as
// attendance.service.spec.ts / clock.service.spec.ts). `AppAttendanceService`'s
// other two constructor dependencies (`dataSource`, `deviceScansService`)
// are never read by `getMyScans()`, so they are passed as inert
// stand-ins. `find()` here optionally returns caller-supplied `rows` (new
// this round) so the overtime-passthrough tests (§B) can assert on what
// the service actually returns, not just what it queried with -- every
// other test still uses the default empty array, unaffected.
class FakeDeviceScanRepo {
    constructor() {
        this.calls = [];
        this.rows = [];
    }
    async find(opts = {}) {
        this.calls.push(opts);
        return this.rows;
    }
}
// claude_prompt.txt (v151 -- Storage Authorization + Attendance Photo
// Integration): the two new constructor dependencies (`storageService`,
// `configService`), as plain fakes -- same "inert stand-in unless a test
// actually exercises it" convention as `dataSource`/`deviceScansService`
// above. `storageOverrides` lets §5.6/§5.2-focused tests below supply real
// behavior (parseStorageKey/exists/config) without affecting the
// `getMyScans` tests above, which never touch either dependency.
function makeService(storageOverrides = {}, configValues = {}) {
    const repo = new FakeDeviceScanRepo();
    const storageService = {
        parseStorageKey: () => null,
        exists: async () => false,
        ...storageOverrides,
    };
    const configService = { get: (key) => configValues[key] };
    const service = new app_attendance_service_1.AppAttendanceService(repo, {}, {}, storageService, configService);
    return { service, repo };
}
// --- Identity / record scope (Phase 5 / Phase 6 §C -- unchanged behavior,
// re-verified fresh this round against the current source) -----------------
(0, node_test_1.test)('getMyScans: scopes the query to the supplied userId via teamMemberId (the hr.device_scans.user_id column)', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1');
    const where = repo.calls[0].where;
    strict_1.default.equal(where.teamMemberId, 'user-1');
});
(0, node_test_1.test)('getMyScans: always filters counted = true', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1');
    const where = repo.calls[0].where;
    strict_1.default.equal(where.counted, true);
});
(0, node_test_1.test)('getMyScans: records belonging to another user are never returned -- the query is scoped to exactly one userId', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { from: '2026-11-01' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.teamMemberId, 'user-1');
    strict_1.default.notEqual(where.teamMemberId, 'user-2');
});
// --- Ordering / pagination / response shape (Phase 5 / Phase 6 §D --
// unchanged behavior) ---------------------------------------------------
(0, node_test_1.test)('getMyScans: ordering is scannedAt DESC, id DESC -- a stable, deterministic secondary key', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1');
    strict_1.default.deepEqual(repo.calls[0].order, { scannedAt: 'DESC', id: 'DESC' });
});
(0, node_test_1.test)('getMyScans: no parameters preserves unbounded behavior (no skip/take)', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1');
    strict_1.default.equal(repo.calls[0].skip, undefined);
    strict_1.default.equal(repo.calls[0].take, undefined);
});
(0, node_test_1.test)('getMyScans: pagination applies the correct skip and take', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { page: 2, limit: 50 });
    strict_1.default.equal(repo.calls[0].skip, 50);
    strict_1.default.equal(repo.calls[0].take, 50);
});
(0, node_test_1.test)('getMyScans: page defaults to 1 when limit is supplied without page', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { limit: 50 });
    strict_1.default.equal(repo.calls[0].skip, 0);
});
(0, node_test_1.test)('getMyScans: no pagination (skip/take) is applied when limit is omitted, even with from/to present', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { from: '2026-11-01', to: '2026-11-30' });
    strict_1.default.equal(repo.calls[0].skip, undefined);
    strict_1.default.equal(repo.calls[0].take, undefined);
});
(0, node_test_1.test)('getMyScans: page without limit is rejected (400), before any repository call', async () => {
    const { BadRequestException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service, repo } = makeService();
    await strict_1.default.rejects(() => service.getMyScans('user-1', { page: 2 }), BadRequestException);
    strict_1.default.equal(repo.calls.length, 0);
});
// --- §A: Work Date Filtering (v143 -- changed this round from
// scanned_at to work_date) ----------------------------------------------
(0, node_test_1.test)('getMyScans: no date parameters produce no workDate condition at all', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', {});
    const where = repo.calls[0].where;
    strict_1.default.equal(where.workDate, undefined);
});
(0, node_test_1.test)('getMyScans: both from and to use an inclusive Between on the plain work_date column, not a timestamp boundary', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { from: '2026-11-01', to: '2026-11-30' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.workDate.type, 'between');
    strict_1.default.deepEqual(where.workDate.value, ['2026-11-01', '2026-11-30']);
});
(0, node_test_1.test)('getMyScans: from-only uses an inclusive >= comparison on work_date', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { from: '2026-11-01' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.workDate.type, 'moreThanOrEqual');
    strict_1.default.equal(where.workDate.value, '2026-11-01');
});
(0, node_test_1.test)('getMyScans: to-only uses an inclusive <= comparison on work_date', async () => {
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { to: '2026-11-30' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.workDate.type, 'lessThanOrEqual');
    strict_1.default.equal(where.workDate.value, '2026-11-30');
});
(0, node_test_1.test)('getMyScans: a reversed date range (from > to) is rejected (400), not silently empty -- unchanged validation', async () => {
    const { BadRequestException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service } = makeService();
    await strict_1.default.rejects(() => service.getMyScans('user-1', { from: '2026-11-30', to: '2026-11-01' }), BadRequestException);
});
(0, node_test_1.test)('getMyScans: a record whose scannedAt calendar date differs from its workDate is still selected by workDate, not scannedAt', async () => {
    // claude_prompt.txt Phase 6 §A: a late-night scan (scannedAt on the 2nd)
    // attributed to the 1st's work_date -- the where clause itself must be
    // built from `workDate`, independent of whatever `scannedAt` holds. The
    // fake repo doesn't filter in-memory (it just records the query), so
    // this asserts on the query shape -- the thing that actually determines
    // which rows a real database would select.
    const { service, repo } = makeService();
    await service.getMyScans('user-1', { from: '2026-11-01', to: '2026-11-01' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.workDate.type, 'between');
    strict_1.default.deepEqual(where.workDate.value, ['2026-11-01', '2026-11-01']);
    strict_1.default.equal('scannedAt' in where, false, 'the where clause must not filter on scannedAt at all');
});
// --- §B: Overtime Response (v143 -- new this round) ----------------------
function scanRow(overrides) {
    return {
        id: 'scan-1',
        deviceId: 'APP',
        machineNo: 1000,
        deviceUserCode: '1',
        teamMemberId: 'user-1',
        scannedAt: new Date('2026-11-02T11:00:00Z'),
        receivedAt: new Date('2026-11-02T11:00:00Z'),
        workDate: '2026-11-02',
        windowCode: 'leave',
        counted: true,
        notCountedReason: null,
        flag: null,
        lateMinutes: null,
        earlyLeaveMinutes: null,
        createdAt: new Date('2026-11-02T11:00:00Z'),
        source: 'app',
        clientRequestId: null,
        latitude: null,
        longitude: null,
        accuracy: null,
        overTime: null,
        ...overrides,
    };
}
(0, node_test_1.test)('getMyScans: a leave record with over_time = 30 is returned with overTime: 30', async () => {
    const { service, repo } = makeService();
    repo.rows = [scanRow({ overTime: 30 })];
    const result = await service.getMyScans('user-1');
    strict_1.default.equal(result[0].overTime, 30);
});
(0, node_test_1.test)('getMyScans: a leave record with over_time = 60 is returned with overTime: 60', async () => {
    const { service, repo } = makeService();
    repo.rows = [scanRow({ overTime: 60 })];
    const result = await service.getMyScans('user-1');
    strict_1.default.equal(result[0].overTime, 60);
});
(0, node_test_1.test)('getMyScans: a record with over_time = NULL returns overTime: null, never coerced to 0', async () => {
    const { service, repo } = makeService();
    repo.rows = [scanRow({ overTime: null })];
    const result = await service.getMyScans('user-1');
    strict_1.default.equal(result[0].overTime, null);
});
(0, node_test_1.test)('getMyScans: a non-leave record preserves its stored NULL overTime value', async () => {
    const { service, repo } = makeService();
    repo.rows = [scanRow({ windowCode: 'morning_in', overTime: null })];
    const result = await service.getMyScans('user-1');
    strict_1.default.equal(result[0].windowCode, 'morning_in');
    strict_1.default.equal(result[0].overTime, null);
});
(0, node_test_1.test)('getMyScans: existing lateMinutes and earlyLeaveMinutes are returned unchanged alongside overTime', async () => {
    const { service, repo } = makeService();
    repo.rows = [scanRow({ lateMinutes: 12, earlyLeaveMinutes: 7, overTime: 15 })];
    const result = await service.getMyScans('user-1');
    strict_1.default.equal(result[0].lateMinutes, 12);
    strict_1.default.equal(result[0].earlyLeaveMinutes, 7);
    strict_1.default.equal(result[0].overTime, 15);
});
// --- §D (continued): multiple records / APP + fingerprint ----------------
(0, node_test_1.test)('getMyScans: multiple records on the same work date are all returned, not collapsed', async () => {
    const { service, repo } = makeService();
    repo.rows = [
        scanRow({ id: 'a', windowCode: 'morning_in', overTime: null }),
        scanRow({ id: 'b', windowCode: 'leave', overTime: 30 }),
    ];
    const result = await service.getMyScans('user-1', { from: '2026-11-02', to: '2026-11-02' });
    strict_1.default.equal(result.length, 2);
    strict_1.default.deepEqual(result.map((r) => r.id).sort(), ['a', 'b']);
});
// --- claude_prompt.txt (v151 §5.2/§5.6) -- attendance photo key
// validation. `resolveAttendancePhotoKey`/`isPhotoEnforcementEnabled` are
// private (called only from inside submitEvent's own transaction, which
// this codebase's existing test convention does not unit-test at all --
// see app-attendance.controller.spec.ts's own header comment: "submitEvent
// ... already had no spec file"). Exercised directly via a cast, same as
// any other private-method unit test -- this validates the business rule
// in isolation without needing a fake DataSource.transaction()/query-
// builder harness this codebase has no precedent for anywhere. ----------
function callResolvePhotoKey(service, userId, key) {
    return service.resolveAttendancePhotoKey(userId, key);
}
(0, node_test_1.test)('resolveAttendancePhotoKey: no key, enforcement disabled (default) -> accepted, returns null', async () => {
    const { service } = makeService();
    const result = await callResolvePhotoKey(service, 'user-1', undefined);
    strict_1.default.equal(result, null);
});
(0, node_test_1.test)('resolveAttendancePhotoKey: no key, enforcement enabled -> rejected', async () => {
    const { service } = makeService({}, { APP_ATTENDANCE_REQUIRE_PHOTO: 'true' });
    await strict_1.default.rejects(() => callResolvePhotoKey(service, 'user-1', undefined));
});
(0, node_test_1.test)('resolveAttendancePhotoKey: malformed key (parseStorageKey returns null) -> rejected (400)', async () => {
    const { BadRequestException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service } = makeService({ parseStorageKey: () => null });
    await strict_1.default.rejects(() => callResolvePhotoKey(service, 'user-1', 'not-a-real-key'), BadRequestException);
});
(0, node_test_1.test)('resolveAttendancePhotoKey: wrong category -> rejected (403)', async () => {
    const { ForbiddenException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service } = makeService({
        parseStorageKey: () => ({ category: 'job-checkin', employeeId: 'user-1' }),
    });
    await strict_1.default.rejects(() => callResolvePhotoKey(service, 'user-1', 'job-checkin/user-1/2026-11-01/x.jpg'), ForbiddenException);
});
(0, node_test_1.test)('resolveAttendancePhotoKey: key belongs to a different employee -> rejected (403), never accepted', async () => {
    const { ForbiddenException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service } = makeService({
        parseStorageKey: () => ({ category: 'attendance', employeeId: 'user-2' }),
    });
    await strict_1.default.rejects(() => callResolvePhotoKey(service, 'user-1', 'attendance/user-2/2026-11-01/x.jpg'), ForbiddenException);
});
(0, node_test_1.test)('resolveAttendancePhotoKey: well-formed, own, correct-category key that was never actually uploaded -> rejected (400)', async () => {
    const { BadRequestException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service } = makeService({
        parseStorageKey: () => ({ category: 'attendance', employeeId: 'user-1' }),
        exists: async () => false,
    });
    await strict_1.default.rejects(() => callResolvePhotoKey(service, 'user-1', 'attendance/user-1/2026-11-01/x.jpg'), BadRequestException);
});
(0, node_test_1.test)('resolveAttendancePhotoKey: valid own attendance-category key that exists -> accepted, returned unchanged', async () => {
    const { service } = makeService({
        parseStorageKey: () => ({ category: 'attendance', employeeId: 'user-1' }),
        exists: async () => true,
    });
    const result = await callResolvePhotoKey(service, 'user-1', 'attendance/user-1/2026-11-01/x.jpg');
    strict_1.default.equal(result, 'attendance/user-1/2026-11-01/x.jpg');
});
(0, node_test_1.test)('getMyScans: APP-sourced and fingerprint-sourced records are both returned with their own overTime', async () => {
    const { service, repo } = makeService();
    repo.rows = [
        scanRow({ id: 'app-row', source: 'app', overTime: 30 }),
        scanRow({ id: 'fp-row', source: 'fingerprint', overTime: 60 }),
    ];
    const result = await service.getMyScans('user-1');
    const appRow = result.find((r) => r.id === 'app-row');
    const fpRow = result.find((r) => r.id === 'fp-row');
    strict_1.default.equal(appRow.source, 'app');
    strict_1.default.equal(appRow.overTime, 30);
    strict_1.default.equal(fpRow.source, 'fingerprint');
    strict_1.default.equal(fpRow.overTime, 60);
});
