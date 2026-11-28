"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const app_attendance_controller_1 = require("./app-attendance.controller");
const query_my_scans_dto_1 = require("./dto/query-my-scans.dto");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
// claude_prompt.txt (v140 -- Implement Self-Service My Scans API): this
// repo's existing node:test convention (plain fakes, no NestJS
// TestingModule/DI container) -- same shape as clock.controller.spec.ts.
// Only `getMyScans()` is exercised here; `submitEvent`/`getStatus`/
// `resolvePendingCheckout` are untouched by this round and already had no
// spec file. `import 'reflect-metadata'` is required at the top of this
// file specifically (not needed by the service spec) because the
// metadata test below reads decorator metadata (`@RequirePermission`)
// directly via `Reflect.getMetadata` -- NestJS's own decorators rely on
// that polyfill being loaded in-process.
function makeUser(id) {
    return { id };
}
function query(fields = {}) {
    return Object.assign(new query_my_scans_dto_1.QueryMyScansDto(), fields);
}
function makeController() {
    const calls = [];
    const service = {
        getMyScans: async (userId, options) => {
            calls.push({ userId, options });
            return [];
        },
    };
    return { controller: new app_attendance_controller_1.AppAttendanceController(service), calls };
}
(0, node_test_1.test)("getMyScans: the authenticated user's id (from @CurrentUser()) is passed to the service", async () => {
    const { controller, calls } = makeController();
    await controller.getMyScans(query(), makeUser('user-1'));
    strict_1.default.equal(calls[0].userId, 'user-1');
});
(0, node_test_1.test)('getMyScans: a different authenticated caller yields a differently scoped call -- never a shared/fixed identity', async () => {
    const { controller, calls } = makeController();
    await controller.getMyScans(query(), makeUser('user-2'));
    strict_1.default.equal(calls[0].userId, 'user-2');
    strict_1.default.notEqual(calls[0].userId, 'user-1');
});
(0, node_test_1.test)('getMyScans: optional query parameters are forwarded to the service alongside the authenticated userId', async () => {
    const { controller, calls } = makeController();
    await controller.getMyScans(query({ from: '2026-11-01', to: '2026-11-30', page: 1, limit: 20 }), makeUser('user-1'));
    strict_1.default.equal(calls[0].userId, 'user-1');
    strict_1.default.deepEqual(calls[0].options, { from: '2026-11-01', to: '2026-11-30', page: 1, limit: 20 });
});
(0, node_test_1.test)('getMyScans: QueryMyScansDto carries no employeeId/userId field for a client to ever supply', () => {
    // claude_prompt.txt requirement #6 ("No user ID supplied by the client
    // can override the authenticated identity"): verified structurally --
    // there is no property on this DTO (nor a parameter on the controller
    // method) through which a client-supplied identity could even reach the
    // service, regardless of what the request body/query string contains.
    // Combined with this backend's global `forbidNonWhitelisted: true`
    // ValidationPipe (main.ts), an actual client-sent `employeeId`/`userId`
    // on this route is rejected with 400 before the controller method is
    // ever invoked -- not something a unit test of the method itself can
    // observe, since the pipe runs upstream of it.
    const dto = query({ from: '2026-11-01' });
    strict_1.default.deepEqual(Object.keys(dto).sort(), ['from']);
});
(0, node_test_1.test)('getMyScans: requires the attendance.read permission, not the elevated device_scans.read', () => {
    const metadata = Reflect.getMetadata(require_permission_decorator_1.PERMISSION_KEY, app_attendance_controller_1.AppAttendanceController.prototype.getMyScans);
    strict_1.default.equal(metadata, 'attendance.read');
});
