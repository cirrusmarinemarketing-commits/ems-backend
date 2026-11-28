"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const permission_guard_1 = require("./permission.guard");
// Implement -- Quotation Permissions & Accepted Immutability: the guard's
// own composed permission-code + access-scope logic was extracted into
// PermissionsService.assertPermission (see permissions.service.spec.ts for
// the full access-scope matrix this guard used to own directly), so
// controller-level and service-level authorization share one
// implementation. This file now only tests that the guard (a) is a no-op
// when no @RequirePermission decorator is present, (b) rejects with no
// authenticated user before ever consulting assertPermission, and (c)
// delegates to assertPermission otherwise and propagates whatever it does.
// Fakes `Reflector`/`PermissionsService` directly -- this repo's existing
// node:test convention (plain fakes, no mocking library, no DI container).
function makeContext(userId) {
    return {
        getHandler: () => ({}),
        switchToHttp: () => ({ getRequest: () => (userId ? { user: { id: userId } } : {}) }),
    };
}
function makeGuard(opts) {
    const reflector = { get: () => opts.required };
    const permissionsService = {
        assertPermission: opts.assertPermission ?? (async () => { }),
    };
    return new permission_guard_1.PermissionGuard(reflector, permissionsService);
}
(0, node_test_1.test)('no @RequirePermission on the handler -- always allowed, assertPermission never even called', async () => {
    let called = false;
    const guard = makeGuard({
        required: undefined,
        assertPermission: async () => {
            called = true;
        },
    });
    strict_1.default.equal(await guard.canActivate(makeContext('u1')), true);
    strict_1.default.equal(called, false);
});
(0, node_test_1.test)('no authenticated user -- rejected before assertPermission is ever called', async () => {
    let called = false;
    const guard = makeGuard({
        required: 'sales.update',
        assertPermission: async () => {
            called = true;
        },
    });
    await strict_1.default.rejects(() => guard.canActivate(makeContext(undefined)), common_1.ForbiddenException);
    strict_1.default.equal(called, false);
});
(0, node_test_1.test)('delegates to assertPermission with the decorator value and the authenticated user id', async () => {
    const seen = [];
    const guard = makeGuard({
        required: 'sales.update',
        assertPermission: async (userId, code) => {
            seen.push({ userId, code });
        },
    });
    strict_1.default.equal(await guard.canActivate(makeContext('u1')), true);
    strict_1.default.deepEqual(seen, [{ userId: 'u1', code: 'sales.update' }]);
});
(0, node_test_1.test)('propagates whatever assertPermission throws', async () => {
    const guard = makeGuard({
        required: 'sales.update',
        assertPermission: async () => {
            throw new common_1.ForbiddenException('Missing permission: sales.update', { errorCode: 'PERMISSION_DENIED' });
        },
    });
    await strict_1.default.rejects(() => guard.canActivate(makeContext('u1')), common_1.ForbiddenException);
});
