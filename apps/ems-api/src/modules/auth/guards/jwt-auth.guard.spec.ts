import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UnauthorizedException } from '@nestjs/common';
import { JwtAuthGuard } from './jwt-auth.guard';

// claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
// Shared Login Session"): this guard gates every protected route in both
// EMS and QT, and this round added the one check that makes logout
// actually revoke an already-issued token (isTokenRevoked(), defined in
// ../auth.service.ts and shared with ssoFromCookie() there) -- previously
// untested at the guard level entirely. Fakes `JwtService`/`User`
// repository directly, same node:test convention as permission.guard.spec.ts
// (plain fakes, no mocking library, no DI container).

function makeContext(authorizationHeader: string | undefined) {
  const request: { headers: Record<string, string | undefined>; user?: unknown } = {
    headers: { authorization: authorizationHeader },
  };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as Parameters<JwtAuthGuard['canActivate']>[0] & { __request: typeof request };
}

// claude_prompt.txt ("v231-R1 -- Migration Rollback Safety and Backend
// Regression Failure Investigation"), Objective 2: isActive/
// sessionsInvalidatedAt were moved from User onto a separate UserAccount
// entity (see user-account.entity.ts's own comment), and the real guard
// was updated to fetch them via `this.userRepository.manager
// .getRepository(UserAccount)` -- but this fake `userRepository` was
// never updated to expose a `.manager` at all, so every test below threw
// "Cannot read properties of undefined (reading 'getRepository')" (or,
// for the one test whose assertion only checked the rejection type, not
// its cause, surfaced instead as an `actual: false` on the wrong check).
// Confirmed pre-existing and unrelated to v231: this guard, entity, and
// spec file are untouched by anything v231 changed. Fixed narrowly, by
// deriving the fake UserAccount row from the same opts.findUser result
// every existing test call site already supplies -- no test() body
// below needed to change.
function makeGuard(opts: {
  verify?: (token: string) => Promise<{ sub: string; iat?: number }>;
  findUser?: (id: string) => Promise<{ id: string; isActive: boolean; sessionsInvalidatedAt: Date | null } | null>;
}) {
  const jwtService = {
    verifyAsync: opts.verify ?? (async () => { throw new Error('invalid'); }),
  } as unknown as ConstructorParameters<typeof JwtAuthGuard>[0];
  let lastFoundUser: { id: string; isActive: boolean; sessionsInvalidatedAt: Date | null } | null = null;
  const userRepository = {
    findOne: async ({ where }: { where: { id: string } }) => {
      lastFoundUser = opts.findUser ? await opts.findUser(where.id) : null;
      return lastFoundUser;
    },
    manager: {
      getRepository: () => ({
        findOne: async () =>
          lastFoundUser
            ? { userId: lastFoundUser.id, isActive: lastFoundUser.isActive, sessionsInvalidatedAt: lastFoundUser.sessionsInvalidatedAt }
            : null,
      }),
    },
  } as unknown as ConstructorParameters<typeof JwtAuthGuard>[1];
  return new JwtAuthGuard(jwtService, userRepository);
}

test('no Authorization header -- rejected before any token verification', async () => {
  const guard = makeGuard({});
  await assert.rejects(
    () => guard.canActivate(makeContext(undefined)),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.equal(((err as UnauthorizedException).getResponse() as { errorCode: string }).errorCode, 'AUTHENTICATION_REQUIRED');
      return true;
    },
  );
});

test('malformed/expired token (verifyAsync throws) -- rejected', async () => {
  const guard = makeGuard({ verify: async () => { throw new Error('jwt expired'); } });
  await assert.rejects(() => guard.canActivate(makeContext('Bearer bad-token')), UnauthorizedException);
});

test('user no longer exists -- rejected', async () => {
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: 1000 }),
    findUser: async () => null,
  });
  await assert.rejects(() => guard.canActivate(makeContext('Bearer t')), UnauthorizedException);
});

test('deactivated account -- rejected even with a structurally valid, non-revoked token', async () => {
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: 1000 }),
    findUser: async () => ({ id: 'u1', isActive: false, sessionsInvalidatedAt: null }),
  });
  await assert.rejects(
    () => guard.canActivate(makeContext('Bearer t')),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.match((err as UnauthorizedException).message, /deactivated/i);
      return true;
    },
  );
});

test('a valid, never-logged-out token passes -- request.user is set', async () => {
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: 1000 }),
    findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
  });
  const context = makeContext('Bearer t');
  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(context.switchToHttp().getRequest().user, { id: 'u1', isActive: true, sessionsInvalidatedAt: null });
});

// v189's actual new behavior: logout sets sessionsInvalidatedAt; any token
// whose `iat` predates it must be rejected, even though its own signature
// and expiry are still perfectly valid.
test('a token issued BEFORE the account last logged out is rejected (revoked)', async () => {
  const loggedOutAt = new Date('2026-11-16T10:00:00Z');
  const tokenIssuedAt = Math.floor(new Date('2026-11-16T09:00:00Z').getTime() / 1000);
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: tokenIssuedAt }),
    findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: loggedOutAt }),
  });
  await assert.rejects(
    () => guard.canActivate(makeContext('Bearer old-token')),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.equal(((err as UnauthorizedException).getResponse() as { errorCode: string }).errorCode, 'AUTHENTICATION_REQUIRED');
      return true;
    },
  );
});

test('a token issued AFTER the account last logged out (a fresh re-login) passes', async () => {
  const loggedOutAt = new Date('2026-11-16T10:00:00Z');
  const tokenIssuedAt = Math.floor(new Date('2026-11-16T10:05:00Z').getTime() / 1000);
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: tokenIssuedAt }),
    findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: loggedOutAt }),
  });
  assert.equal(await guard.canActivate(makeContext('Bearer new-token')), true);
});

test('a user who has never logged out (sessionsInvalidatedAt is null) is never rejected on this basis', async () => {
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: 1 }),
    findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
  });
  assert.equal(await guard.canActivate(makeContext('Bearer t')), true);
});

// claude_prompt.txt (v202 -- "Secure SSO Handoff & Session Lifecycle
// Implementation"): a QT SSO handoff credential (AuthService.
// issueQtHandoffToken(), carries `type: 'qt_handoff'`) must never work as a
// normal API access token -- this is the guard-side half of that
// guarantee (the other half, that a normal access token is rejected by
// the handoff *exchange*, is covered in auth.service.qtHandoff.spec.ts).
test('a token carrying a `type` claim (e.g. a QT SSO handoff credential) is rejected, even though its signature/expiry/user/revocation are all otherwise fine', async () => {
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: 1000, type: 'qt_handoff' }),
    findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
  });
  await assert.rejects(
    () => guard.canActivate(makeContext('Bearer handoff-token')),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.equal(((err as UnauthorizedException).getResponse() as { errorCode: string }).errorCode, 'AUTHENTICATION_REQUIRED');
      return true;
    },
  );
});

test('a plain access token with no `type` claim at all still passes (unaffected by the v202 check)', async () => {
  const guard = makeGuard({
    verify: async () => ({ sub: 'u1', iat: 1000 }),
    findUser: async () => ({ id: 'u1', isActive: true, sessionsInvalidatedAt: null }),
  });
  assert.equal(await guard.canActivate(makeContext('Bearer plain-token')), true);
});
