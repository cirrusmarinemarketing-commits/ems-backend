"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const attendance_controller_1 = require("./attendance.controller");
const query_attendance_dto_1 = require("./dto/query-attendance.dto");
// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.2): this repo's existing node:test
// convention (plain fakes, no NestJS TestingModule/DI container), same
// shape as clock.controller.spec.ts (v129) -- GET /attendance had no spec
// file at all before this round.
function makeUser(id) {
    return { id };
}
function query(fields = {}) {
    return Object.assign(new query_attendance_dto_1.QueryAttendanceDto(), fields);
}
function makeController(opts) {
    const calls = [];
    const service = {
        findAll: async (employeeId, options) => {
            calls.push({ employeeId, options });
            return opts.records ?? [];
        },
    };
    const permissionsService = {
        getPermissionCodesForUser: async () => new Set(opts.elevated ? ['attendance.read', 'attendance.update'] : ['attendance.read']),
    };
    return { controller: new attendance_controller_1.AttendanceRecordController(service, permissionsService), calls };
}
(0, node_test_1.test)('findAll: an ordinary user retrieves only their own records', async () => {
    const { controller, calls } = makeController({ elevated: false });
    await controller.findAll(query(), makeUser('user-1'));
    strict_1.default.equal(calls.length, 1);
    strict_1.default.equal(calls[0].employeeId, 'user-1');
});
(0, node_test_1.test)('findAll: an ordinary user supplying another employeeId is still restricted to their own records', async () => {
    const { controller, calls } = makeController({ elevated: false });
    await controller.findAll(query({ employeeId: 'other-user' }), makeUser('user-1'));
    strict_1.default.equal(calls[0].employeeId, 'user-1', 'the supplied employeeId must be ignored, never trusted');
});
(0, node_test_1.test)('findAll: an elevated user retrieves a specific employee\'s records', async () => {
    const { controller, calls } = makeController({ elevated: true });
    await controller.findAll(query({ employeeId: 'other-user' }), makeUser('manager-1'));
    strict_1.default.equal(calls[0].employeeId, 'other-user');
});
(0, node_test_1.test)('findAll: an elevated user omitting employeeId retrieves all permitted records', async () => {
    const { controller, calls } = makeController({ elevated: true });
    await controller.findAll(query(), makeUser('manager-1'));
    strict_1.default.equal(calls[0].employeeId, undefined);
});
(0, node_test_1.test)('findAll: date/pagination options are passed through to the service unchanged', async () => {
    const { controller, calls } = makeController({ elevated: false });
    await controller.findAll(query({ from: '2026-11-01', to: '2026-11-30', limit: 50 }), makeUser('user-1'));
    strict_1.default.deepEqual(calls[0].options, { from: '2026-11-01', to: '2026-11-30', page: undefined, limit: 50 });
});
(0, node_test_1.test)('findAll: page without limit is rejected with 400 before any service call', async () => {
    const { controller, calls } = makeController({ elevated: false });
    await strict_1.default.rejects(() => controller.findAll(query({ page: 2 }), makeUser('user-1')), common_1.BadRequestException);
    strict_1.default.equal(calls.length, 0, 'the service must never be called for a rejected request');
});
(0, node_test_1.test)('findAll: a reversed date range is rejected with 400 before any service call', async () => {
    const { controller, calls } = makeController({ elevated: false });
    await strict_1.default.rejects(() => controller.findAll(query({ from: '2026-11-30', to: '2026-11-01' }), makeUser('user-1')), common_1.BadRequestException);
    strict_1.default.equal(calls.length, 0);
});
(0, node_test_1.test)('findAll: no parameters at all preserves today\'s unbounded, unpaginated call shape', async () => {
    const { controller, calls } = makeController({ elevated: true });
    await controller.findAll(query(), makeUser('manager-1'));
    strict_1.default.deepEqual(calls[0].options, { from: undefined, to: undefined, page: undefined, limit: undefined });
});
