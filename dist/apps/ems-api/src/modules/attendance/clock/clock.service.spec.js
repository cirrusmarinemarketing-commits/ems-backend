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
const clock_service_1 = require("./clock.service");
const bangkok_time_util_1 = require("../../../common/bangkok-time.util");
// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.4): same fake-repository convention as
// attendance.service.spec.ts -- records every `FindManyOptions` passed to
// `.find()` for direct inspection, no real database connection. Only
// `clockAttendanceRepository` is exercised by `findAll`/`findForEmployee`
// (the two methods this round touches) -- the other three constructor
// dependencies (`attendanceRecordRepository`, `workSessionRepository`,
// `workingScheduleService`) are never called by either method, so they
// are passed as empty stand-ins, not faithfully faked.
class FakeClockAttendanceRepo {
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
    const repo = new FakeClockAttendanceRepo();
    const service = new clock_service_1.ClockAttendanceService(repo, {}, {}, {});
    return { service, repo };
}
(0, node_test_1.test)('findAll: no parameters preserves unbounded, unfiltered behavior', async () => {
    const { service, repo } = makeService();
    await service.findAll();
    strict_1.default.deepEqual(repo.calls[0].where, {});
    strict_1.default.equal(repo.calls[0].skip, undefined);
    strict_1.default.equal(repo.calls[0].take, undefined);
});
// claude_prompt.txt (v135 -- Exclusive Bangkok Date Boundary Hardening):
// the upper boundary is now exclusive (`timestamp < the day after "to"
// begins`), not `bangkokDateBounds(to).end`'s old inclusive-but-
// millisecond-limited value -- a JavaScript `Date` cannot represent the
// PostgreSQL microsecond precision that boundary was never structurally
// safe against (v134 audit). These tests verify the query operator and
// the exclusive boundary instant itself, not a `.999500`-type timestamp
// (which no JavaScript `Date` can represent, so no test claims to insert
// or compare one).
(0, node_test_1.test)('findAll: from only uses an inclusive Bangkok start boundary (moreThanOrEqual)', async () => {
    const { service, repo } = makeService();
    await service.findAll({ from: '2026-11-01' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.timestamp.type, 'moreThanOrEqual');
    strict_1.default.deepEqual(where.timestamp.value, (0, bangkok_time_util_1.bangkokDateBounds)('2026-11-01').start);
});
(0, node_test_1.test)('findAll: to only uses an exclusive upper boundary (lessThan) at the start of the following Bangkok day', async () => {
    const { service, repo } = makeService();
    await service.findAll({ to: '2026-11-30' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.timestamp.type, 'lessThan');
    strict_1.default.deepEqual(where.timestamp.value, (0, bangkok_time_util_1.bangkokDateBounds)('2026-12-01').start);
    strict_1.default.equal(where.timestamp.value.toISOString(), '2026-11-30T17:00:00.000Z', 'start of the NEXT Bangkok day (+07:00), expressed in UTC');
});
(0, node_test_1.test)('findAll: both from and to produce an inclusive-start/exclusive-end And() condition, not Between()', async () => {
    const { service, repo } = makeService();
    await service.findAll({ from: '2026-11-01', to: '2026-11-30' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.timestamp.type, 'and');
    const [lower, upper] = where.timestamp.value;
    strict_1.default.equal(lower.type, 'moreThanOrEqual');
    strict_1.default.deepEqual(lower.value, (0, bangkok_time_util_1.bangkokDateBounds)('2026-11-01').start);
    strict_1.default.equal(upper.type, 'lessThan');
    strict_1.default.deepEqual(upper.value, (0, bangkok_time_util_1.bangkokDateBounds)('2026-12-01').start);
});
(0, node_test_1.test)('findAll: no date parameters produce no timestamp condition at all', async () => {
    const { service, repo } = makeService();
    await service.findAll({});
    strict_1.default.deepEqual(repo.calls[0].where, {});
});
(0, node_test_1.test)('findAll: month-end rollover -- to=2026-11-30 produces an exclusive boundary at 2026-12-01 start', async () => {
    const { service, repo } = makeService();
    await service.findAll({ to: '2026-11-30' });
    const where = repo.calls[0].where;
    strict_1.default.deepEqual(where.timestamp.value, (0, bangkok_time_util_1.bangkokDateBounds)('2026-12-01').start);
});
(0, node_test_1.test)('findAll: year-end rollover -- to=2026-12-31 produces an exclusive boundary at 2027-01-01 start', async () => {
    const { service, repo } = makeService();
    await service.findAll({ to: '2026-12-31' });
    const where = repo.calls[0].where;
    strict_1.default.deepEqual(where.timestamp.value, (0, bangkok_time_util_1.bangkokDateBounds)('2027-01-01').start);
});
(0, node_test_1.test)('findAll: pagination applies the correct skip and take', async () => {
    const { service, repo } = makeService();
    await service.findAll({ page: 2, limit: 50 });
    strict_1.default.equal(repo.calls[0].skip, 50);
    strict_1.default.equal(repo.calls[0].take, 50);
});
(0, node_test_1.test)('findAll: page defaults to 1 when limit is supplied without page', async () => {
    const { service, repo } = makeService();
    await service.findAll({ limit: 50 });
    strict_1.default.equal(repo.calls[0].skip, 0);
});
(0, node_test_1.test)('findAll: no pagination is applied when limit is omitted', async () => {
    const { service, repo } = makeService();
    await service.findAll({ from: '2026-11-01' });
    strict_1.default.equal(repo.calls[0].skip, undefined);
    strict_1.default.equal(repo.calls[0].take, undefined);
});
(0, node_test_1.test)('findAll: ordering is timestamp DESC, id DESC -- a stable, deterministic secondary key', async () => {
    const { service, repo } = makeService();
    await service.findAll();
    strict_1.default.deepEqual(repo.calls[0].order, { timestamp: 'DESC', id: 'DESC' });
});
(0, node_test_1.test)('findForEmployee: userId combines with date filters in the same where clause', async () => {
    const { service, repo } = makeService();
    await service.findForEmployee('user-1', { from: '2026-11-01' });
    const where = repo.calls[0].where;
    strict_1.default.equal(where.userId, 'user-1');
    strict_1.default.equal(where.timestamp.type, 'moreThanOrEqual');
});
(0, node_test_1.test)('findForEmployee: no date parameters preserves the existing unbounded per-employee query', async () => {
    const { service, repo } = makeService();
    await service.findForEmployee('user-1');
    strict_1.default.deepEqual(repo.calls[0].where, { userId: 'user-1' });
});
(0, node_test_1.test)('findAll: a reversed date range (from > to) is rejected (400), not silently empty', async () => {
    const { BadRequestException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    const { service } = makeService();
    await strict_1.default.rejects(() => service.findAll({ from: '2026-11-30', to: '2026-11-01' }), BadRequestException);
});
