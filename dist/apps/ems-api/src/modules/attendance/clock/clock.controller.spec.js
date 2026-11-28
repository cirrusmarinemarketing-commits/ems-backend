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
const clock_controller_1 = require("./clock.controller");
const query_attendance_dto_1 = require("../dto/query-attendance.dto");
// claude_prompt.txt (v129 -- Fix Attendance Clock Status Authorization):
// this repo's existing node:test convention (plain fakes, no mocking
// library, no NestJS TestingModule/DI container) -- same shape as
// permission.guard.spec.ts. Only `status()`'s own new authorization
// branch is exercised here; findAll/findOne/checkIn/checkOut are
// untouched by this round and already had no spec file to extend.
function makeUser(id) {
    return { id };
}
function makeController(opts) {
    const service = {
        findLastEvent: async (_employeeId) => opts.lastEvent ?? null,
    };
    const permissionsService = {
        getPermissionCodesForUser: async () => new Set(opts.elevated ? ['attendance.read', 'attendance.update'] : ['attendance.read']),
    };
    return new clock_controller_1.ClockAttendanceController(service, permissionsService);
}
(0, node_test_1.test)('status: an ordinary (non-elevated) employee can query their own status', async () => {
    const controller = makeController({ elevated: false, lastEvent: { clockType: 'clock_in' } });
    const result = await controller.status('user-1', makeUser('user-1'));
    strict_1.default.deepEqual(result, { clockedIn: true, lastEvent: { clockType: 'clock_in' } });
});
(0, node_test_1.test)('status: an ordinary (non-elevated) employee cannot query another employee\'s status', async () => {
    const controller = makeController({ elevated: false });
    await strict_1.default.rejects(() => controller.status('other-user', makeUser('user-1')), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.match(err.message, /only view your own attendance status/);
        return true;
    });
});
(0, node_test_1.test)('status: an elevated user (holds attendance.update) can query another employee\'s status', async () => {
    const controller = makeController({ elevated: true, lastEvent: { clockType: 'clock_out' } });
    const result = await controller.status('other-user', makeUser('manager-1'));
    strict_1.default.deepEqual(result, { clockedIn: false, lastEvent: { clockType: 'clock_out' } });
});
(0, node_test_1.test)('status: a missing employeeId is rejected the same way as before this fix (unchanged behavior)', async () => {
    const controller = makeController({ elevated: false });
    await strict_1.default.rejects(() => controller.status('', makeUser('user-1')), (err) => {
        strict_1.default.ok(err instanceof common_1.NotFoundException);
        return true;
    });
});
(0, node_test_1.test)('status: an elevated user querying their own id is still allowed (not a self-only regression)', async () => {
    const controller = makeController({ elevated: true, lastEvent: null });
    const result = await controller.status('manager-1', makeUser('manager-1'));
    strict_1.default.deepEqual(result, { clockedIn: false, lastEvent: null });
});
// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.3): findAll()'s own authorization
// behavior -- unchanged by this round, but never had its own test before
// (only status() did, from v129). A separate fake-controller factory from
// `makeController` above since findAll() needs `findAll`/`findForEmployee`
// faked, not `findLastEvent` -- status()'s own tests above are untouched.
function query(fields = {}) {
    return Object.assign(new query_attendance_dto_1.QueryAttendanceDto(), fields);
}
function makeFindAllController(opts) {
    const calls = [];
    const service = {
        findAll: async (options) => {
            calls.push({ method: 'findAll', options });
            return [];
        },
        findForEmployee: async (employeeId, options) => {
            calls.push({ method: 'findForEmployee', employeeId, options });
            return [];
        },
    };
    const permissionsService = {
        getPermissionCodesForUser: async () => new Set(opts.elevated ? ['attendance.read', 'attendance.update'] : ['attendance.read']),
    };
    return { controller: new clock_controller_1.ClockAttendanceController(service, permissionsService), calls };
}
(0, node_test_1.test)('findAll: an ordinary user retrieves only their own events', async () => {
    const { controller, calls } = makeFindAllController({ elevated: false });
    await controller.findAll(query(), makeUser('user-1'));
    strict_1.default.deepEqual(calls, [{ method: 'findForEmployee', employeeId: 'user-1', options: { from: undefined, to: undefined, page: undefined, limit: undefined } }]);
});
(0, node_test_1.test)('findAll: an ordinary user supplying another employeeId remains restricted to their own events', async () => {
    const { controller, calls } = makeFindAllController({ elevated: false });
    await controller.findAll(query({ employeeId: 'other-user' }), makeUser('user-1'));
    strict_1.default.equal(calls[0].method, 'findForEmployee');
    strict_1.default.equal(calls[0].employeeId, 'user-1', 'the supplied employeeId must be ignored, never trusted');
});
(0, node_test_1.test)('findAll: an elevated user retrieves a specific employee\'s events', async () => {
    const { controller, calls } = makeFindAllController({ elevated: true });
    await controller.findAll(query({ employeeId: 'other-user' }), makeUser('manager-1'));
    strict_1.default.equal(calls[0].method, 'findForEmployee');
    strict_1.default.equal(calls[0].employeeId, 'other-user');
});
(0, node_test_1.test)('findAll: an elevated user omitting employeeId retrieves all permitted events', async () => {
    const { controller, calls } = makeFindAllController({ elevated: true });
    await controller.findAll(query(), makeUser('manager-1'));
    strict_1.default.equal(calls[0].method, 'findAll', 'omitted employeeId must call the unscoped findAll(), not findForEmployee()');
});
(0, node_test_1.test)('findAll: page without limit is rejected with 400 before any service call', async () => {
    const { controller, calls } = makeFindAllController({ elevated: false });
    const { BadRequestException } = await Promise.resolve().then(() => __importStar(require('@nestjs/common')));
    await strict_1.default.rejects(() => controller.findAll(query({ page: 2 }), makeUser('user-1')), BadRequestException);
    strict_1.default.equal(calls.length, 0);
});
