"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const permissions_service_1 = require("./permissions.service");
// Implement -- Quotation Permissions & Accepted Immutability: assertPermission
// is the composed permission-code + access-scope check extracted out of
// PermissionGuard (which now just delegates to it), so controller-level and
// service-level authorization share one implementation. This is the same
// 9-case matrix permission.guard.spec.ts used to test inline against the
// guard's own fakes -- moved here since the actual logic now lives in this
// service, not the guard. Fakes `DataSource.query` directly, routed by a
// substring of the SQL (this repo's existing node:test convention, e.g.
// team-members.service.spec.ts's makeFakeDataSource).
function makeService(opts) {
    const dataSource = {
        query: async (sql) => {
            if (sql.includes('core.role_permissions')) {
                return (opts.codes ?? []).map((code) => ({ code }));
            }
            if (sql.includes('FROM core.permissions')) {
                return [{ domain: opts.domain ?? null }];
            }
            // claude_prompt.txt ("update the backend code so it matches this
            // schema"): access_scope moved to core.user_accounts.
            if (sql.includes('FROM core.user_accounts')) {
                return [{ access_scope: opts.scope ?? null }];
            }
            return [];
        },
    };
    return new permissions_service_1.PermissionsService(dataSource);
}
(0, node_test_1.test)('missing the base permission grant -- rejected before access scope is even checked', async () => {
    const service = makeService({ codes: [], domain: 'office', scope: 'hybrid' });
    await strict_1.default.rejects(() => service.assertPermission('u1', 'work_orders.create'), common_1.ForbiddenException);
});
(0, node_test_1.test)('shared-domain permission -- access scope never restricts it even when it would otherwise mismatch', async () => {
    const service = makeService({ codes: ['attendance.create'], domain: 'shared', scope: 'field_only' });
    await strict_1.default.doesNotReject(() => service.assertPermission('u1', 'attendance.create'));
});
(0, node_test_1.test)('null access scope (unrestricted/non-human account) -- bypasses the domain check entirely', async () => {
    const service = makeService({ codes: ['inventory.create'], domain: 'field', scope: null });
    await strict_1.default.doesNotReject(() => service.assertPermission('u1', 'inventory.create'));
});
(0, node_test_1.test)('hybrid access scope -- allowed on both field and office domains', async () => {
    const fieldService = makeService({ codes: ['inventory.create'], domain: 'field', scope: 'hybrid' });
    await strict_1.default.doesNotReject(() => fieldService.assertPermission('u1', 'inventory.create'));
    const officeService = makeService({ codes: ['settings.update'], domain: 'office', scope: 'hybrid' });
    await strict_1.default.doesNotReject(() => officeService.assertPermission('u1', 'settings.update'));
});
(0, node_test_1.test)('field_only access scope -- allowed on a field-domain permission', async () => {
    const service = makeService({ codes: ['inventory.create'], domain: 'field', scope: 'field_only' });
    await strict_1.default.doesNotReject(() => service.assertPermission('u1', 'inventory.create'));
});
(0, node_test_1.test)('field_only access scope -- rejected on an office-domain permission, even though the role grants it', async () => {
    const service = makeService({ codes: ['settings.update'], domain: 'office', scope: 'field_only' });
    await strict_1.default.rejects(() => service.assertPermission('u1', 'settings.update'), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.match(err.message, /access scope is field_only.*office-side permission/);
        return true;
    });
});
(0, node_test_1.test)('office_only access scope -- rejected on a field-domain permission, even though the role grants it', async () => {
    const service = makeService({ codes: ['inventory.create'], domain: 'field', scope: 'office_only' });
    await strict_1.default.rejects(() => service.assertPermission('u1', 'inventory.create'), (err) => {
        strict_1.default.ok(err instanceof common_1.ForbiddenException);
        strict_1.default.match(err.message, /access scope is office_only.*field-side permission/);
        return true;
    });
});
(0, node_test_1.test)('office_only access scope -- allowed on an office-domain permission', async () => {
    const service = makeService({ codes: ['settings.update'], domain: 'office', scope: 'office_only' });
    await strict_1.default.doesNotReject(() => service.assertPermission('u1', 'settings.update'));
});
// Quotation-specific dynamic authorization (Implement -- Quotation
// Permissions & Accepted Immutability, §4): the exact scenario the task
// calls out by name -- a user with sales.approve but not sales.update must
// still be able to perform the transition that requires it, and vice versa.
(0, node_test_1.test)('sales.approve without sales.update -- permitted for the code it actually holds', async () => {
    const service = makeService({ codes: ['sales.approve'], domain: 'office', scope: 'hybrid' });
    await strict_1.default.doesNotReject(() => service.assertPermission('u1', 'sales.approve'));
    await strict_1.default.rejects(() => service.assertPermission('u1', 'sales.update'), common_1.ForbiddenException);
});
(0, node_test_1.test)('sales.update without sales.approve -- cannot satisfy a check that requires sales.approve', async () => {
    const service = makeService({ codes: ['sales.update'], domain: 'office', scope: 'hybrid' });
    await strict_1.default.doesNotReject(() => service.assertPermission('u1', 'sales.update'));
    await strict_1.default.rejects(() => service.assertPermission('u1', 'sales.approve'), common_1.ForbiddenException);
});
