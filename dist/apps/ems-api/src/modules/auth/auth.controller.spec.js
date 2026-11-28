"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const auth_controller_1 = require("./auth.controller");
// claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
// Shared Login Session"): focused coverage for logout()'s new behavior --
// identifying the caller from the cookie or Bearer header and calling
// invalidateSessions(), which is what actually makes "logout invalidates
// the shared session, not just local frontend state" true. login()/sso()/
// me() are untouched by this round and have no existing spec file to
// extend here. Plain fakes (no Express app, no supertest), this repo's
// existing node:test convention.
function makeRes() {
    const calls = [];
    return {
        cookie: (...args) => calls.push({ name: 'cookie', args }),
        clearCookie: (...args) => calls.push({ name: 'clearCookie', args }),
        calls,
    };
}
function makeController(opts) {
    const invalidateCalls = [];
    const authService = {
        verifyAccessToken: opts.verifyAccessToken,
        invalidateSessions: async (userId) => {
            invalidateCalls.push(userId);
        },
    };
    const controller = new auth_controller_1.AuthController(authService);
    const req = { headers: { cookie: opts.cookieHeader, authorization: opts.authorizationHeader } };
    return { controller, req, invalidateCalls };
}
(0, node_test_1.test)('logout(): a valid session cookie identifies the caller -- invalidateSessions is called with that user id', async () => {
    const { controller, req, invalidateCalls } = makeController({
        cookieHeader: 'ems_sso=cookie-token; other=1',
        verifyAccessToken: async (token) => (token === 'cookie-token' ? { sub: 'u1', exp: 9999999999 } : null),
    });
    const res = makeRes();
    const result = await controller.logout(req, res);
    strict_1.default.deepEqual(result, { ok: true });
    strict_1.default.deepEqual(invalidateCalls, ['u1']);
    strict_1.default.ok(res.calls.some((c) => c.name === 'clearCookie'));
});
(0, node_test_1.test)('logout(): no cookie, but a Bearer header -- still identifies the caller and invalidates', async () => {
    const { controller, req, invalidateCalls } = makeController({
        authorizationHeader: 'Bearer bearer-token',
        verifyAccessToken: async (token) => (token === 'bearer-token' ? { sub: 'u2', exp: 9999999999 } : null),
    });
    const res = makeRes();
    await controller.logout(req, res);
    strict_1.default.deepEqual(invalidateCalls, ['u2']);
});
(0, node_test_1.test)('logout(): cookie present but invalid/expired -- falls back to the Bearer header', async () => {
    const { controller, req, invalidateCalls } = makeController({
        cookieHeader: 'ems_sso=stale-cookie',
        authorizationHeader: 'Bearer fresh-bearer',
        verifyAccessToken: async (token) => {
            if (token === 'stale-cookie')
                return null;
            if (token === 'fresh-bearer')
                return { sub: 'u3', exp: 9999999999 };
            return null;
        },
    });
    const res = makeRes();
    await controller.logout(req, res);
    strict_1.default.deepEqual(invalidateCalls, ['u3']);
});
(0, node_test_1.test)('logout(): neither cookie nor Bearer header -- harmless no-op, still clears the cookie and returns ok', async () => {
    const { controller, req, invalidateCalls } = makeController({
        verifyAccessToken: async () => null,
    });
    const res = makeRes();
    const result = await controller.logout(req, res);
    strict_1.default.deepEqual(result, { ok: true });
    strict_1.default.deepEqual(invalidateCalls, []);
    strict_1.default.ok(res.calls.some((c) => c.name === 'clearCookie'));
});
(0, node_test_1.test)('logout(): both present but both invalid -- no-op, no crash', async () => {
    const { controller, req, invalidateCalls } = makeController({
        cookieHeader: 'ems_sso=bad',
        authorizationHeader: 'Bearer also-bad',
        verifyAccessToken: async () => null,
    });
    const res = makeRes();
    const result = await controller.logout(req, res);
    strict_1.default.deepEqual(result, { ok: true });
    strict_1.default.deepEqual(invalidateCalls, []);
});
