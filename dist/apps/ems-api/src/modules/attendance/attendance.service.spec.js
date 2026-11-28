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
const attendance_service_1 = require("./attendance.service");
// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.4): this repo's existing node:test
// convention -- a plain fake repository that records every `FindManyOptions`
// object passed to `.find()` for direct inspection, rather than
// simulating real TypeORM/Postgres query execution (no database
// connection is made, per the task's own restriction). `manager.query`
// is faked to return no rows -- `attachUserNames()`'s own batch lookup is
// exercised but not the subject of these tests.
class FakeAttendanceRecordRepo {
    constructor() {
        this.calls = [];
        this.manager = { query: async () => [] };
    }
    async find(opts = {}) {
        this.calls.push(opts);
        return [];
    }
}
function makeService() {
    const repo = new FakeAttendanceRecordRepo();
    const service = new attendance_service_1.AttendanceRecordService(repo);
    return { service, repo };
}
(0, node_test_1.test)('findAll: no parameters preserves unbounded, unfiltered behavior', async () => {
    const { service, repo } = makeService();
    await service.findAll();
    strict_1.default.deepEqual(repo.calls[0].where, {});
    strict_1.default.equal(repo.calls[0].skip, undefined);
    strict_1.default.equal(repo.calls[0].take, undefined);
});
(0, node_test_1.test)('findAll: date filtering with both boundaries uses an inclusive Between on the plain date column', async () => {
    const { service, repo } = makeService();
    await service.findAll(undefined, { from: '2026-11-01', to: '2026-11-30' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.date.type, 'between');
    strict_1.default.deepEqual(where.date.value, ['2026-11-01', '2026-11-30']);
});
(0, node_test_1.test)('findAll: filtering with only from uses an open-ended >= comparison', async () => {
    const { service, repo } = makeService();
    await service.findAll(undefined, { from: '2026-11-01' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.date.type, 'moreThanOrEqual');
    strict_1.default.equal(where.date.value, '2026-11-01');
});
(0, node_test_1.test)('findAll: filtering with only to uses an open-ended <= comparison', async () => {
    const { service, repo } = makeService();
    await service.findAll(undefined, { to: '2026-11-30' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.date.type, 'lessThanOrEqual');
    strict_1.default.equal(where.date.value, '2026-11-30');
});
(0, node_test_1.test)('findAll: pagination applies the correct skip and take', async () => {
    const { service, repo } = makeService();
    await service.findAll(undefined, { page: 3, limit: 25 });
    strict_1.default.equal(repo.calls[0].skip, 50);
    strict_1.default.equal(repo.calls[0].take, 25);
});
(0, node_test_1.test)('findAll: page defaults to 1 when limit is supplied without page', async () => {
    const { service, repo } = makeService();
    await service.findAll(undefined, { limit: 25 });
    strict_1.default.equal(repo.calls[0].skip, 0);
    strict_1.default.equal(repo.calls[0].take, 25);
});
(0, node_test_1.test)('findAll: no pagination (skip/take) is applied when limit is omitted, even with from/to present', async () => {
    const { service, repo } = makeService();
    await service.findAll(undefined, { from: '2026-11-01', to: '2026-11-30' });
    strict_1.default.equal(repo.calls[0].skip, undefined);
    strict_1.default.equal(repo.calls[0].take, undefined);
});
(0, node_test_1.test)('findAll: ordering is date DESC, id DESC -- a stable, deterministic secondary key', async () => {
    const { service, repo } = makeService();
    await service.findAll();
    strict_1.default.deepEqual(repo.calls[0].order, { date: 'DESC', id: 'DESC' });
});
(0, node_test_1.test)('findAll: employeeId still combines with date filters in the same where clause', async () => {
    const { service, repo } = makeService();
    await service.findAll('user-1', { from: '2026-11-01' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.employeeId, 'user-1');
    strict_1.default.equal(where.date.type, 'moreThanOrEqual');
});
(0, node_test_1.test)('findAll: a reversed date range (from > to) is rejected (400), not silently empty', async () => {
    const { BadRequestException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service } = makeService();
    await strict_1.default.rejects(() => service.findAll(undefined, { from: '2026-11-30', to: '2026-11-01' }), BadRequestException);
});
