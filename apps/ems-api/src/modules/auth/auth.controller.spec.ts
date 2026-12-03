import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'reflect-metadata';
import { AuthController } from './auth.controller';
import { PERMISSION_KEY } from './decorators/require-permission.decorator';
import type { AuthService } from './auth.service';

// claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
// Shared Login Session"): focused coverage for logout()'s new behavior --
// identifying the caller from the cookie or Bearer header and calling
// invalidateSessions(), which is what actually makes "logout invalidates
// the shared session, not just local frontend state" true. login()/sso()/
// me() are untouched by this round and have no existing spec file to
// extend here. Plain fakes (no Express app, no supertest), this repo's
// existing node:test convention.

function makeRes() {
  const calls: { name: string; args: unknown[] }[] = [];
  return {
    cookie: (...args: unknown[]) => calls.push({ name: 'cookie', args }),
    clearCookie: (...args: unknown[]) => calls.push({ name: 'clearCookie', args }),
    calls,
  };
}

function makeController(opts: {
  cookieHeader?: string;
  authorizationHeader?: string;
  verifyAccessToken: (token: string) => Promise<{ sub: string; exp: number } | null>;
}) {
  const invalidateCalls: string[] = [];
  const authService = {
    verifyAccessToken: opts.verifyAccessToken,
    invalidateSessions: async (userId: string) => {
      invalidateCalls.push(userId);
    },
  } as unknown as AuthService;

  const controller = new AuthController(authService);
  const req = { headers: { cookie: opts.cookieHeader, authorization: opts.authorizationHeader } };
  return { controller, req, invalidateCalls };
}

test('logout(): a valid session cookie identifies the caller -- invalidateSessions is called with that user id', async () => {
  const { controller, req, invalidateCalls } = makeController({
    cookieHeader: 'ems_sso=cookie-token; other=1',
    verifyAccessToken: async (token) => (token === 'cookie-token' ? { sub: 'u1', exp: 9999999999 } : null),
  });
  const res = makeRes();

  const result = await controller.logout(req as any, res as any);

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(invalidateCalls, ['u1']);
  assert.ok(res.calls.some((c) => c.name === 'clearCookie'));
});

test('logout(): no cookie, but a Bearer header -- still identifies the caller and invalidates', async () => {
  const { controller, req, invalidateCalls } = makeController({
    authorizationHeader: 'Bearer bearer-token',
    verifyAccessToken: async (token) => (token === 'bearer-token' ? { sub: 'u2', exp: 9999999999 } : null),
  });
  const res = makeRes();

  await controller.logout(req as any, res as any);

  assert.deepEqual(invalidateCalls, ['u2']);
});

test('logout(): cookie present but invalid/expired -- falls back to the Bearer header', async () => {
  const { controller, req, invalidateCalls } = makeController({
    cookieHeader: 'ems_sso=stale-cookie',
    authorizationHeader: 'Bearer fresh-bearer',
    verifyAccessToken: async (token) => {
      if (token === 'stale-cookie') return null;
      if (token === 'fresh-bearer') return { sub: 'u3', exp: 9999999999 };
      return null;
    },
  });
  const res = makeRes();

  await controller.logout(req as any, res as any);

  assert.deepEqual(invalidateCalls, ['u3']);
});

test('logout(): neither cookie nor Bearer header -- harmless no-op, still clears the cookie and returns ok', async () => {
  const { controller, req, invalidateCalls } = makeController({
    verifyAccessToken: async () => null,
  });
  const res = makeRes();

  const result = await controller.logout(req as any, res as any);

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(invalidateCalls, []);
  assert.ok(res.calls.some((c) => c.name === 'clearCookie'));
});

test('logout(): both present but both invalid -- no-op, no crash', async () => {
  const { controller, req, invalidateCalls } = makeController({
    cookieHeader: 'ems_sso=bad',
    authorizationHeader: 'Bearer also-bad',
    verifyAccessToken: async () => null,
  });
  const res = makeRes();

  const result = await controller.logout(req as any, res as any);

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(invalidateCalls, []);
});

// [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
// Finding 1, CRITICAL regression test] GET /auth/users/:id used to carry
// only JwtAuthGuard -- no PermissionGuard, no @RequirePermission -- so
// any authenticated user of any role could fetch any other employee's
// full PII by id. Fixed by requiring `user_access.read`, the same code
// the equivalent GET /user-access/users/:id/details route already uses.
test('getUserById() now requires the user_access.read permission (was unguarded before this round)', () => {
  assert.equal(
    Reflect.getMetadata(PERMISSION_KEY, AuthController.prototype.getUserById),
    'user_access.read',
  );
});
