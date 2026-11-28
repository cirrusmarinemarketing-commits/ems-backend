"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserSessionInvalidation1788533000000 = void 0;
// claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
// Shared Login Session"): a real gap found while live-testing the shared
// session end to end (progress_log_v2.md v189 §... has the full trace) --
// `POST /auth/logout` has only ever cleared the `ems_sso` COOKIE
// (`res.clearCookie(...)`, auth.controller.ts). The JWT itself is a
// stateless, self-contained token with no revocation mechanism anywhere
// in this codebase -- `JwtAuthGuard`/`ssoFromCookie()` only ever check the
// signature, expiry, and `isActive`, never anything tied to "was this
// account logged out since this token was issued." Consequence, verified
// by reading the actual request path rather than assumed: an app that
// already holds a copy of the raw access token in its own storage (QT's
// `sessionStorage`, exactly as v185 built it) keeps working for the rest
// of that token's 24h lifetime even after the user logs out from the
// OTHER app -- logging out only ever stopped the cookie-based bridge from
// handing out a NEW session, it never invalidated one already issued.
// This directly contradicts this task's own explicit requirement #5
// ("Logging out from either system must terminate the shared login
// session. The other system must recognize that the session is no longer
// valid") and acceptance criterion ("Logging out from either system
// invalidates access in both").
//
// Minimal, additive, reversible: one nullable timestamp on `core.users`.
// NULL (the default for every existing row) means "never explicitly
// logged out" -- every current session for every existing user stays
// valid exactly as it is today; nothing is force-logged-out by running
// this. Checked by comparing it against a token's own `iat` (issued-at)
// claim at verification time (JwtAuthGuard, AuthService.ssoFromCookie) --
// see those files for the actual enforcement, added in the same round.
class UserSessionInvalidation1788533000000 {
    constructor() {
        this.name = 'UserSessionInvalidation1788533000000';
    }
    async up(queryRunner) {
        await queryRunner.query(`
      ALTER TABLE core.users
      ADD COLUMN sessions_invalidated_at timestamptz NULL;
    `);
        await queryRunner.query(`
      COMMENT ON COLUMN core.users.sessions_invalidated_at IS
        'v189: set to now() on POST /auth/logout. Any JWT whose iat (issued-at) claim predates this timestamp is treated as revoked, even if it has not yet reached its own exp. NULL means no logout has ever explicitly invalidated this account''s sessions.';
    `);
    }
    async down(queryRunner) {
        await queryRunner.query(`ALTER TABLE core.users DROP COLUMN IF EXISTS sessions_invalidated_at;`);
    }
}
exports.UserSessionInvalidation1788533000000 = UserSessionInvalidation1788533000000;
