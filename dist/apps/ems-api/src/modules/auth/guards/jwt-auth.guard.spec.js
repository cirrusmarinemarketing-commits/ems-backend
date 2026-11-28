"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("./jwt-auth.guard");
// claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
// Shared Login Session"): this guard gates every protected route in both
// EMS and QT, and this round added the one check that makes logout
// actually revoke an already-issued token (isTokenRevoked(), defined in
// ../auth.service.ts and shared with ssoFromCookie() there) -- previously
// untested at the guard level entirely. Fakes `JwtService`/`User`
// repository directly, same node:test convention as permission.guard.spec.ts
// (plain fakes, no mocking library, no DI container).
function makeContext(authorizationHeader) {
    const request = {
        headers: { authorization: authorizationHeader },
    };
    return {
        switchToHttp: () => ({ getRequest: () => request }),
    };
}
function makeGuard(opts) {
    const jwtService = {
        verifyAsync: opts.verify ?? (async () => { throw new Error('invalid'); }),
    };
    const userRepository = {
        findOne: async ({ where }) => (opts.findUser ? opts.findUser(where.id) : null),
    };
    return new jwt_auth_guard_1.JwtAuthGuard(jwtService, userRepository);
}
(0, node_test_1.test)('no Authorization header -- rejected before any token verification', async () => {
    const guard = makeGuard({});
    await strict_1.default.rejects(() => guard.canActivate(makeContext(undefined)), (err) => {
        strict_1.default.ok(err instanceof common_1.UnauthorizedException);
        strict_1.default.equal(err.getResponse().errorCode, 'AUTHENTICATION_REQUIRED');
        return true;
    });
});
(0, node_test_1.test)('malformed/expired token (verifyAsync throws) -- rejected', async () => {
    const guard = makeGuard({ verify: async () => { throw new Error('jwt expired'); } });
    await strict_1.default.rejects(() => guard.canActivate(makeContext('Bearer bad-token')), common_1.UnauthorizedException);
});
(0, node_test_1.test)('user no longer exists -- rejected', async () => {
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: 1000 }),
        findUser: async () => null,
    });
    await strict_1.default.rejects(() => guard.canActivate(makeContext('Bearer t')), common_1.UnauthorizedException);
});
(0, node_test_1.test)('deactivated account -- rejected even with a structurally valid, non-revoked token', async () => {
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: 1000 }),
        findUser: async () => ({ id: 'u1', isActive: false, sessionsInvalidatedAt: null }),
    });
    await strict_1.default.rejects(() => guard.canActivate(makeContext('Bearer t')), (err) => {
        strict_1.default.ok(err instanceof common_1.UnauthorizedException);
        strict_1.default.match(err.message, /deactivated/i);
        return true;
    });
});
(0, node_test_1.test)('a valid, never-logged-out token passes -- request.user is set', async () => {
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: 1000 }),
        findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
    });
    const context = makeContext('Bearer t');
    strict_1.default.equal(await guard.canActivate(context), true);
    strict_1.default.deepEqual(context.switchToHttp().getRequest().user, { id: 'u1', isActive: true, sessionsInvalidatedAt: null });
});
// v189's actual new behavior: logout sets sessionsInvalidatedAt; any token
// whose `iat` predates it must be rejected, even though its own signature
// and expiry are still perfectly valid.
(0, node_test_1.test)('a token issued BEFORE the account last logged out is rejected (revoked)', async () => {
    const loggedOutAt = new Date('2026-11-16T10:00:00Z');
    const tokenIssuedAt = Math.floor(new Date('2026-11-16T09:00:00Z').getTime() / 1000);
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: tokenIssuedAt }),
        findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: loggedOutAt }),
    });
    await strict_1.default.rejects(() => guard.canActivate(makeContext('Bearer old-token')), (err) => {
        strict_1.default.ok(err instanceof common_1.UnauthorizedException);
        strict_1.default.equal(err.getResponse().errorCode, 'AUTHENTICATION_REQUIRED');
        return true;
    });
});
(0, node_test_1.test)('a token issued AFTER the account last logged out (a fresh re-login) passes', async () => {
    const loggedOutAt = new Date('2026-11-16T10:00:00Z');
    const tokenIssuedAt = Math.floor(new Date('2026-11-16T10:05:00Z').getTime() / 1000);
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: tokenIssuedAt }),
        findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: loggedOutAt }),
    });
    strict_1.default.equal(await guard.canActivate(makeContext('Bearer new-token')), true);
});
(0, node_test_1.test)('a user who has never logged out (sessionsInvalidatedAt is null) is never rejected on this basis', async () => {
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: 1 }),
        findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
    });
    strict_1.default.equal(await guard.canActivate(makeContext('Bearer t')), true);
});
// claude_prompt.txt (v202 -- "Secure SSO Handoff & Session Lifecycle
// Implementation"): a QT SSO handoff credential (AuthService.
// issueQtHandoffToken(), carries `type: 'qt_handoff'`) must never work as a
// normal API access token -- this is the guard-side half of that
// guarantee (the other half, that a normal access token is rejected by
// the handoff *exchange*, is covered in auth.service.qtHandoff.spec.ts).
(0, node_test_1.test)('a token carrying a `type` claim (e.g. a QT SSO handoff credential) is rejected, even though its signature/expiry/user/revocation are all otherwise fine', async () => {
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: 1000, type: 'qt_handoff' }),
        findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
    });
    await strict_1.default.rejects(() => guard.canActivate(makeContext('Bearer handoff-token')), (err) => {
        strict_1.default.ok(err instanceof common_1.UnauthorizedException);
        strict_1.default.equal(err.getResponse().errorCode, 'AUTHENTICATION_REQUIRED');
        return true;
    });
});
(0, node_test_1.test)('a plain access token with no `type` claim at all still passes (unaffected by the v202 check)', async () => {
    const guard = makeGuard({
        verify: async () => ({ sub: 'u1', iat: 1000 }),
        findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
    });
    strict_1.default.equal(await guard.canActivate(makeContext('Bearer plain-token')), true);
});
