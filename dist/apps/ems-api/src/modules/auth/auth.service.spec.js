"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const common_1 = require("@nestjs/common");
const auth_service_1 = require("./auth.service");
// claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
// Shared Login Session"): focused tests for this round's own additions
// only -- isTokenRevoked() (the pure predicate shared with JwtAuthGuard,
// see that file's own spec for the guard-level coverage),
// ssoFromCookie()'s new revocation check, and invalidateSessions(). Not a
// full AuthService test suite: login()/me()/buildUserResponse() have
// their own heavy repository/DataSource dependency graph untouched by
// this round and are not re-tested here. Plain fakes, no mocking library,
// no NestJS TestingModule -- this repo's existing node:test convention.
(0, node_test_1.test)('isTokenRevoked: no sessionsInvalidatedAt at all -- never revoked', () => {
    strict_1.default.equal((0, auth_service_1.isTokenRevoked)(null, 1000), false);
});
(0, node_test_1.test)('isTokenRevoked: iat missing/undefined -- treated as not revoked (signature/expiry checks upstream are what actually guard a malformed token)', () => {
    strict_1.default.equal((0, auth_service_1.isTokenRevoked)(new Date('2026-01-01'), undefined), false);
});
(0, node_test_1.test)('isTokenRevoked: token issued well before the invalidation timestamp (beyond the grace window) -- revoked', () => {
    const invalidatedAt = new Date('2026-11-16T10:00:00Z');
    const iat = Math.floor(new Date('2026-11-16T09:59:55Z').getTime() / 1000);
    strict_1.default.equal((0, auth_service_1.isTokenRevoked)(invalidatedAt, iat), true);
});
(0, node_test_1.test)('isTokenRevoked: token issued well after the invalidation timestamp -- not revoked', () => {
    const invalidatedAt = new Date('2026-11-16T10:00:00Z');
    const iat = Math.floor(new Date('2026-11-16T10:00:05Z').getTime() / 1000);
    strict_1.default.equal((0, auth_service_1.isTokenRevoked)(invalidatedAt, iat), false);
});
// Found by actually running the live login -> logout -> re-login sequence
// against a real server (progress_log_v2.md v189): a JWT `iat` has only
// whole-second precision, so a brand-new token issued in the SAME
// wall-clock second as a (sub-second-precision) logout can floor to a
// moment that appears to precede it, even though it was genuinely issued
// after. The 1-second grace window exists specifically so this case is
// NOT revoked.
(0, node_test_1.test)('isTokenRevoked: a fresh token issued within the same wall-clock second as logout is NOT revoked (the real bug this round found and fixed)', () => {
    const invalidatedAt = new Date('2026-11-16T10:00:00.450Z');
    // A token signed at 10:00:00.500Z (50ms after the logout instant, still
    // genuinely "after") floors to iat = 10:00:00.000 under the JWT spec --
    // provably "before" 10:00:00.450Z by raw comparison alone.
    const iat = Math.floor(new Date('2026-11-16T10:00:00.500Z').getTime() / 1000);
    strict_1.default.equal((0, auth_service_1.isTokenRevoked)(invalidatedAt, iat), false);
});
(0, node_test_1.test)('isTokenRevoked: a token from a full second before logout is still correctly revoked despite the grace window', () => {
    const invalidatedAt = new Date('2026-11-16T10:00:00.000Z');
    const iat = Math.floor(new Date('2026-11-16T09:59:58.000Z').getTime() / 1000);
    strict_1.default.equal((0, auth_service_1.isTokenRevoked)(invalidatedAt, iat), true);
});
// Stub repositories that throw if touched -- proves ssoFromCookie()
// rejects a revoked token BEFORE ever reaching buildUserResponse()'s own
// (unrelated, unfaked) dependency graph, not just that it eventually
// returns an error for some other reason.
function makeUntouchableRepo(label) {
    return {
        findOne: async () => { throw new Error(`${label}.findOne should not have been called`); },
        update: async () => { throw new Error(`${label}.update should not have been called`); },
    };
}
function makeAuthService(opts) {
    const userRepository = {
        findOne: async () => (opts.user ? { id: opts.user.id } : null),
        update: async () => { },
    };
    // claude_prompt.txt ("update the backend code so it matches this
    // schema"): is_active/sessions_invalidated_at now live on
    // core.user_accounts, fetched by userId -- same opts.user fixture, just
    // read from the account repository ssoFromCookie() actually queries now.
    const userAccountRepository = {
        findOne: async () => opts.user,
    };
    const jwtService = { verifyAsync: opts.verify };
    const service = new auth_service_1.AuthService(userRepository, userAccountRepository, makeUntouchableRepo('userProfileRepository'), {}, jwtService, {});
    return { service, userRepository };
}
(0, node_test_1.test)('ssoFromCookie(): a revoked cookie token is rejected before buildUserResponse() (or any other dependency) is ever touched', async () => {
    const invalidatedAt = new Date('2026-11-16T10:00:00Z');
    const tokenIat = Math.floor(new Date('2026-11-16T09:00:00Z').getTime() / 1000);
    const { service } = makeAuthService({
        verify: async () => ({ sub: 'u1', iat: tokenIat }),
        user: { id: 'u1', isActive: true, sessionsInvalidatedAt: invalidatedAt },
    });
    await strict_1.default.rejects(() => service.ssoFromCookie('revoked-cookie-token'), (err) => {
        strict_1.default.ok(err instanceof common_1.UnauthorizedException);
        strict_1.default.match(err.message, /invalid or expired session/i);
        return true;
    });
});
(0, node_test_1.test)('invalidateSessions(): writes sessionsInvalidatedAt as a fresh Date for exactly the given user id', async () => {
    // claude_prompt.txt ("update the backend code so it matches this
    // schema"): sessions_invalidated_at moved to core.user_accounts --
    // invalidateSessions() now writes there, keyed by userId, not to
    // core.users by id.
    const calls = [];
    const userAccountRepository = {
        findOne: async () => { throw new Error('should not be called'); },
        update: async (criteria, patch) => {
            calls.push({ criteria, patch });
        },
    };
    const service = new auth_service_1.AuthService(makeUntouchableRepo('userRepository'), userAccountRepository, makeUntouchableRepo('userProfileRepository'), {}, {}, {});
    const before = Date.now();
    await service.invalidateSessions('u1');
    const after = Date.now();
    strict_1.default.equal(calls.length, 1);
    strict_1.default.deepEqual(calls[0].criteria, { userId: 'u1' });
    const patch = calls[0].patch;
    strict_1.default.ok(patch.sessionsInvalidatedAt instanceof Date);
    strict_1.default.ok(patch.sessionsInvalidatedAt.getTime() >= before && patch.sessionsInvalidatedAt.getTime() <= after);
});
