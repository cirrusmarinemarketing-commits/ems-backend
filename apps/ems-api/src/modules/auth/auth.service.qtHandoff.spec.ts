import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService, QT_HANDOFF_TOKEN_TYPE } from './auth.service';

// claude_prompt.txt (v202 -- "Secure SSO Handoff & Session Lifecycle
// Implementation", reference investigation v201): focused tests for this
// round's own additions only -- issueQtHandoffToken(), exchangeQtHandoffToken(),
// and ssoFromCookie()'s new rejection of a `type`-carrying token. Same plain
// fakes, no mocking library, no NestJS TestingModule convention as
// auth.service.spec.ts (v189). The guard-side half of "a handoff credential
// cannot be used as a normal access token" is covered separately in
// guards/jwt-auth.guard.spec.ts.

function makeUntouchableRepo(label: string) {
  return {
    findOne: async () => { throw new Error(`${label}.findOne should not have been called`); },
    update: async () => { throw new Error(`${label}.update should not have been called`); },
  };
}

// Benign fakes for the dependencies buildUserResponse() touches on every
// success path (userAccountRepository/userProfileRepository/dataSource) --
// none of this round's own logic, just the plumbing a successful
// exchangeQtHandoffToken() has to pass through to return a SessionResult.
function makeAuthService(opts: {
  verify?: (token: string) => Promise<any>;
  sign?: (payload: any, options?: any) => Promise<string>;
  user: { id: string; isActive: boolean; sessionsInvalidatedAt: Date | null } | null;
}) {
  const userRepository = {
    findOne: async () => (opts.user ? { id: opts.user.id } : null),
    update: async () => {},
  };
  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): is_active/sessions_invalidated_at now live on
  // core.user_accounts, read by exchangeQtHandoffToken()/ssoFromCookie()
  // from this repository, not from `user` any more -- same opts.user
  // fixture, now also serving as the account row by userId.
  const userAccountRepository = { findOne: async () => opts.user };
  const userProfileRepository = { findOne: async () => null };
  const dataSource = { query: async () => [] };
  const jwtService = {
    verifyAsync: opts.verify ?? (async () => { throw new Error('should not verify'); }),
    signAsync: opts.sign ?? (async () => { throw new Error('should not sign'); }),
  };
  const permissionsService = {
    getRolesForUser: async () => ['sales'],
    getPermissionCodesForUser: async () => new Set(['sales.read']),
  };
  const service = new AuthService(
    userRepository as unknown as ConstructorParameters<typeof AuthService>[0],
    userAccountRepository as unknown as ConstructorParameters<typeof AuthService>[1],
    userProfileRepository as unknown as ConstructorParameters<typeof AuthService>[2],
    dataSource as unknown as ConstructorParameters<typeof AuthService>[3],
    jwtService as unknown as ConstructorParameters<typeof AuthService>[4],
    permissionsService as unknown as ConstructorParameters<typeof AuthService>[5],
  );
  return { service };
}

// Requirement 1 + 6: an authenticated caller can request a handoff
// credential, and it carries the expected purpose claim (plus a jti, for
// replay protection -- see requirement 12 below).
test('issueQtHandoffToken(): signs {sub, type: qt_handoff, jti} with a short, separate expiry -- never the global 24h default', async () => {
  const signCalls: { payload: any; options: any }[] = [];
  const { service } = makeAuthService({
    sign: async (payload, options) => {
      signCalls.push({ payload, options });
      return 'signed-handoff-token';
    },
    user: null,
  });

  const result = await service.issueQtHandoffToken('u1');

  assert.equal(result.handoffToken, 'signed-handoff-token');
  assert.equal(signCalls.length, 1);
  assert.equal(signCalls[0].payload.sub, 'u1');
  assert.equal(signCalls[0].payload.type, QT_HANDOFF_TOKEN_TYPE);
  assert.ok(typeof signCalls[0].payload.jti === 'string' && signCalls[0].payload.jti.length > 0);
  // Deliberately short-lived (60s) -- NOT the 24h session length. Section
  // 2A's "24-hour lifetime starting from handoff issuance" describes the
  // resulting QT *session* (the access token exchangeQtHandoffToken()
  // mints below, with no expiresIn override = the global 24h default),
  // not this transient, single-use credential -- see this file's own
  // header comment and auth.service.ts's QT_HANDOFF_TOKEN_TTL comment for
  // why a long-lived handoff credential would be the wrong design.
  assert.equal(signCalls[0].options.expiresIn, '60s');
});

// Requirement 9 (the exchange side) + 10: only a token carrying the exact
// purpose claim is accepted; a normal access token (no `type` at all) is
// rejected by the exchange, not silently treated as a handoff credential.
test('exchangeQtHandoffToken(): a plain access token (no `type` claim) is rejected', async () => {
  const { service } = makeAuthService({
    verify: async () => ({ sub: 'u1', iat: 1000, exp: 1000 + 24 * 60 * 60, jti: 'j1' }),
    user: { id: 'u1', isActive: true, sessionsInvalidatedAt: null },
  });

  await assert.rejects(
    () => service.exchangeQtHandoffToken('plain-access-token'),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.match((err as UnauthorizedException).message, /invalid or expired handoff token/i);
      return true;
    },
  );
});

test('exchangeQtHandoffToken(): a token with the wrong `type` value is rejected', async () => {
  const { service } = makeAuthService({
    verify: async () => ({ sub: 'u1', iat: 1000, exp: 1000 + 60, type: 'something_else', jti: 'j1' }),
    user: { id: 'u1', isActive: true, sessionsInvalidatedAt: null },
  });

  await assert.rejects(() => service.exchangeQtHandoffToken('wrong-type-token'), UnauthorizedException);
});

test('exchangeQtHandoffToken(): an expired/malformed token (verifyAsync throws) is rejected', async () => {
  const { service } = makeAuthService({
    verify: async () => { throw new Error('jwt expired'); },
    user: null,
  });

  await assert.rejects(() => service.exchangeQtHandoffToken('bad-token'), UnauthorizedException);
});

// Requirement 5 (inactive user) for the exchange path specifically --
// the mint-side equivalent is already covered generically by
// JwtAuthGuard's own "deactivated account" test, since issueQtHandoffToken
// is only ever reached through that guard.
test('exchangeQtHandoffToken(): a deactivated user is rejected even with an otherwise-valid handoff token', async () => {
  const { service } = makeAuthService({
    verify: async () => ({ sub: 'u1', iat: 1000, exp: 1000 + 60, type: QT_HANDOFF_TOKEN_TYPE, jti: 'j1' }),
    user: { id: 'u1', isActive: false, sessionsInvalidatedAt: null },
  });

  await assert.rejects(
    () => service.exchangeQtHandoffToken('deactivated-user-token'),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.match((err as UnauthorizedException).message, /deactivated/i);
      return true;
    },
  );
});

// Requirement 11: logout (sessionsInvalidatedAt) continues to reject a
// credential issued before it -- including a handoff credential, not just
// an ordinary access token.
test('exchangeQtHandoffToken(): a handoff token issued BEFORE the account last logged out is rejected (revoked)', async () => {
  const loggedOutAt = new Date('2026-11-25T10:00:00Z');
  const tokenIat = Math.floor(new Date('2026-11-25T09:00:00Z').getTime() / 1000);
  const { service } = makeAuthService({
    verify: async () => ({ sub: 'u1', iat: tokenIat, exp: tokenIat + 60, type: QT_HANDOFF_TOKEN_TYPE, jti: 'j1' }),
    user: { id: 'u1', isActive: true, sessionsInvalidatedAt: loggedOutAt },
  });

  await assert.rejects(() => service.exchangeQtHandoffToken('revoked-handoff-token'), UnauthorizedException);
});

// Requirement 7: the resulting SESSION (the minted access token) has a
// 24-hour expiration -- verified here by confirming exchangeQtHandoffToken()
// signs the fresh token with NO expiresIn override, i.e. it inherits
// AuthModule's global `expiresIn: '24h'` exactly like login() does, rather
// than any shorter/longer duration of its own.
test('exchangeQtHandoffToken(): on success, mints a FRESH plain access token (no `type`, no expiresIn override -- inherits the global 24h) and returns the full session shape', async () => {
  const signCalls: { payload: any; options: any }[] = [];
  const { service } = makeAuthService({
    verify: async () => ({ sub: 'u1', iat: 1000, exp: 1000 + 60, type: QT_HANDOFF_TOKEN_TYPE, jti: 'fresh-jti' }),
    sign: async (payload, options) => {
      signCalls.push({ payload, options });
      return 'fresh-24h-access-token';
    },
    user: { id: 'u1', isActive: true, sessionsInvalidatedAt: null },
  });

  const result = await service.exchangeQtHandoffToken('valid-handoff-token');

  assert.equal(result.accessToken, 'fresh-24h-access-token');
  assert.equal(signCalls.length, 1);
  assert.deepEqual(signCalls[0].payload, { sub: 'u1' });
  assert.equal(signCalls[0].options, undefined);
  assert.equal(result.roles.length > 0, true);
  assert.deepEqual(result.permissions, ['sales.read']);
});

// Requirement 12: "do not claim one-time use unless it is actually
// enforced" -- this proves it actually is. Same handoff token/jti,
// exchanged twice: the second call must fail even though the token
// itself hasn't expired and the user/revocation state hasn't changed.
test('exchangeQtHandoffToken(): replaying the same (already-consumed) handoff token is rejected', async () => {
  const payload = { sub: 'u1', iat: 1000, exp: Math.floor(Date.now() / 1000) + 60, type: QT_HANDOFF_TOKEN_TYPE, jti: `replay-${Date.now()}-${Math.random()}` };
  const { service } = makeAuthService({
    verify: async () => payload,
    sign: async () => 'fresh-access-token',
    user: { id: 'u1', isActive: true, sessionsInvalidatedAt: null },
  });

  const first = await service.exchangeQtHandoffToken('same-handoff-token');
  assert.equal(first.accessToken, 'fresh-access-token');

  await assert.rejects(
    () => service.exchangeQtHandoffToken('same-handoff-token'),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.match((err as UnauthorizedException).message, /already used/i);
      return true;
    },
  );
});

// Defense in depth: ssoFromCookie() (the cookie-based session path) must
// also never accept a handoff credential, the same as JwtAuthGuard. Uses
// an untouchable user repository (same proof style as the existing
// "revoked cookie token" test in auth.service.spec.ts) so a passing test
// actually proves the rejection happens BEFORE any user lookup, not just
// that it eventually fails for some other reason.
test('ssoFromCookie(): a token carrying a `type` claim (a handoff credential) is rejected, never reaching the user lookup', async () => {
  const userRepository = makeUntouchableRepo('userRepository');
  const jwtService = { verifyAsync: async () => ({ sub: 'u1', iat: 1000, type: QT_HANDOFF_TOKEN_TYPE }) };
  const service = new AuthService(
    userRepository as unknown as ConstructorParameters<typeof AuthService>[0],
    makeUntouchableRepo('userAccountRepository') as unknown as ConstructorParameters<typeof AuthService>[1],
    makeUntouchableRepo('userProfileRepository') as unknown as ConstructorParameters<typeof AuthService>[2],
    {} as unknown as ConstructorParameters<typeof AuthService>[3],
    jwtService as unknown as ConstructorParameters<typeof AuthService>[4],
    {} as unknown as ConstructorParameters<typeof AuthService>[5],
  );

  await assert.rejects(
    () => service.ssoFromCookie('handoff-token-as-cookie'),
    (err: unknown) => {
      assert.ok(err instanceof UnauthorizedException);
      assert.match((err as UnauthorizedException).message, /invalid or expired session/i);
      return true;
    },
  );
});
