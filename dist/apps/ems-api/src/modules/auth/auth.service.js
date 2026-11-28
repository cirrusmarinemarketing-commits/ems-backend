"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = exports.QT_HANDOFF_TOKEN_TYPE = void 0;
exports.isTokenRevoked = isTokenRevoked;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const jwt_1 = require("@nestjs/jwt");
const typeorm_2 = require("typeorm");
const node_crypto_1 = require("node:crypto");
const user_entity_1 = require("../user-access/entities/user.entity");
const user_account_entity_1 = require("../user-access/entities/user-account.entity");
const user_profile_entity_1 = require("../user-access/entities/user-profile.entity");
const permissions_service_1 = require("./permissions.service");
const password_util_1 = require("../../common/password.util");
// claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
// Shared Login Session"): the one rule both JwtAuthGuard and
// ssoFromCookie() below enforce -- a token issued strictly before the
// account's last logout is revoked, regardless of its own `exp`. A plain
// exported function (not a method) so JwtAuthGuard can use the exact same
// check without a new service-to-guard dependency; both already read
// `sessionsInvalidatedAt` off the same `User` entity they already fetch.
// `iat` is `undefined` only for a hand-crafted/malformed token that
// somehow still passed signature verification (should not happen in
// practice) -- treated as NOT revoked by this check alone, same as a user
// with no `sessionsInvalidatedAt` at all; signature/expiry verification
// upstream is what actually guards against a forged token either way.
//
// GRACE_MS, found by actually running this live (not by inspection): a
// standard JWT `iat` claim has only whole-SECOND precision, while
// `sessionsInvalidatedAt` (a plain `new Date()`) has sub-second
// precision. A real logout-then-immediately-log-back-in within the same
// wall-clock second produced a fresh token whose `iat` floors to the
// START of that second -- which is provably earlier than the logout's
// own sub-second instant within it -- and that brand-new, legitimate
// token was incorrectly rejected as revoked. GRACE_MS closes that false
// positive, at the cost of a worst-case false-negative window of just
// under 2 seconds (iat's own up-to-999ms floor, plus this 1000ms grace) --
// i.e. a token issued up to ~2s before logout could, in the unluckiest
// alignment, still be accepted. That's an accepted trade-off: the point of
// this feature is collapsing a 24-hour exposure window to near-zero, not
// to the exact millisecond, and no realistic human logout-then-login
// happens within 2 seconds anyway.
const GRACE_MS = 1000;
function isTokenRevoked(sessionsInvalidatedAt, iat) {
    if (!sessionsInvalidatedAt || !iat)
        return false;
    return iat * 1000 < sessionsInvalidatedAt.getTime() - GRACE_MS;
}
// claude_prompt.txt (v202 -- "Secure SSO Handoff & Session Lifecycle
// Implementation", reference investigation v201): v201 found the EMS -> QT
// handoff forwarding EMS's own long-lived access token unchanged, so a QT
// session's remaining life was whatever was left on the ORIGINAL EMS login,
// not a fresh 24h. This type claim is what makes a handoff credential a
// distinct, narrower-purpose token instead of just "another access token":
// JwtAuthGuard and ssoFromCookie() both now reject any token carrying it
// (a handoff credential must never work as a normal Bearer/cookie session),
// and exchangeQtHandoffToken() below accepts ONLY a token carrying it (a
// normal access token must never be usable as a handoff credential). A
// plain access token (login, the exchange below) still carries no `type`
// claim at all -- unchanged shape, so existing EMS/QT access-token
// validation paths need no migration of already-issued tokens.
exports.QT_HANDOFF_TOKEN_TYPE = 'qt_handoff';
// Deliberately short: this token exists only to cross from an EMS page
// load to QT's first request a moment later, never to be held onto or
// used as an ongoing session (the ongoing QT session is the fresh, normal
// 24h access token exchangeQtHandoffToken() mints once this is consumed).
const QT_HANDOFF_TOKEN_TTL = '60s';
// claude_prompt.txt (v202), Token Compatibility: "design replay protection
// and token consumption explicitly... do not claim one-time use unless it
// is actually enforced." A jti is marked consumed the moment
// exchangeQtHandoffToken() accepts it, so a captured/leaked handoff token
// (e.g. from browser history, a proxy log, a shoulder-surfed URL during
// the handoff) cannot be replayed to mint a second QT session, even within
// its own 60s window. In-memory only, deliberately -- this backend runs as
// a single Node process (package.json's `start`/`start:dev` are plain
// `ts-node`, no cluster/pm2, confirmed by reading those scripts), so a
// module-level Map is a reliable single source of truth for this
// deployment; it is NOT durable across a process restart, and would NOT be
// reliable if this process were ever horizontally scaled to multiple
// instances behind a load balancer -- flagged in this round's report
// rather than solved here, since that would require a shared store
// (Redis/DB) and this task's own restrictions require stopping to report a
// new infrastructure requirement rather than silently adding one. Entries
// are pruned opportunistically (every check) by their own `exp`, so this
// never grows past the number of handoffs issued in the last 60 seconds.
const consumedHandoffJtis = new Map();
function pruneAndCheckHandoffReplay(jti, expiresAtMs) {
    const now = Date.now();
    for (const [existingJti, expiresAt] of consumedHandoffJtis) {
        if (expiresAt <= now)
            consumedHandoffJtis.delete(existingJti);
    }
    if (consumedHandoffJtis.has(jti))
        return true;
    consumedHandoffJtis.set(jti, expiresAtMs);
    return false;
}
let AuthService = class AuthService {
    constructor(userRepository, userAccountRepository, userProfileRepository, dataSource, jwtService, permissionsService) {
        this.userRepository = userRepository;
        this.userAccountRepository = userAccountRepository;
        this.userProfileRepository = userProfileRepository;
        this.dataSource = dataSource;
        this.jwtService = jwtService;
        this.permissionsService = permissionsService;
    }
    /**
     * Validate username and password.
     * Username is case-insensitive.
     * Password hash is stored in core.user_accounts.
     */
    async validateCredentials(username, password) {
        const account = await this.userAccountRepository
            .createQueryBuilder('account')
            .addSelect('account.passwordHash')
            .where('lower(account.username) = lower(:username)', {
            username,
        })
            .getOne();
        if (!account || !account.passwordHash) {
            return null;
        }
        const isPasswordValid = await (0, password_util_1.comparePassword)(password, account.passwordHash);
        if (!isPasswordValid) {
            return null;
        }
        account.passwordHash = null;
        return account;
    }
    // claude_prompt.txt (v127 -- Add Canonical Employee Code to Profile and
    // Remove Stale Can Login Field): core.employees has no TypeORM entity
    // anywhere in this codebase (confirmed again this round, by grep, same
    // as AppAttendanceService.resolveEmployeeEligibility's own long-standing
    // comment saying the same thing) -- this follows that exact existing
    // raw-SQL `this.dataSource.query(sql, [params])` convention rather than
    // introducing a new entity or migration, as this task's own restriction
    // requires. A direct `WHERE user_id = $1` against core.employees is the
    // "equivalent single-user lookup" to a LEFT JOIN here: buildUserResponse
    // already has the user's own id from the already-fetched `User` row, so
    // there is nothing from core.users itself this query needs to contribute
    // -- it can never fail to return a row due to a missing *user*, only
    // return zero rows when that user has no matching employees row, which
    // is handled below exactly the same as a present-but-NULL employee_code.
    // core.users.employee_code (the legacy, retired column) is never read
    // here, by name or as a fallback, per this task's own explicit
    // restriction.
    async getEmployeeCode(userId) {
        const rows = await this.dataSource.query(`SELECT employee_code FROM core.employees WHERE user_id = $1`, [userId]);
        const raw = rows[0]?.employee_code ?? null;
        // bigint comes back from `pg` as a string by default (precision
        // safety) -- the same coercion TeamMember.entity.ts's own
        // `employeeCode` column transformer already applies to this identical
        // underlying column type, since this task's own response contract is
        // "a JSON number, or null."
        return raw === null ? null : Number(raw);
    }
    /**
     * Build the user response from the normalized tables.
     */
    async buildUserResponse(user) {
        const [account, profile, employeeCode] = await Promise.all([
            this.userAccountRepository.findOne({
                where: { userId: user.id },
            }),
            this.userProfileRepository.findOne({
                where: { userId: user.id },
            }),
            this.getEmployeeCode(user.id),
        ]);
        const firstName = profile?.firstName ?? null;
        const lastName = profile?.lastName ?? null;
        const fullName = [firstName, lastName]
            .filter(Boolean)
            .join(' ');
        return {
            id: user.id,
            username: account?.username ?? '',
            name: fullName,
            firstName,
            lastName,
            email: profile?.email ?? null,
            phone: profile?.phone ?? null,
            avatarPath: profile?.avatarPath ?? null,
            address: profile?.address ?? null,
            city: profile?.city ?? null,
            country: profile?.country ?? null,
            departmentId: user.departmentId,
            isActive: account?.isActive ?? false,
            accessScope: account?.accessScope ?? null,
            employeeCode,
            lastLoginAt: account?.lastLoginAt ?? null,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };
    }
    /**
     * Create a new login session.
     */
    async login(dto) {
        const account = await this.validateCredentials(dto.username, dto.password);
        // Do not reveal whether the username or password is incorrect.
        if (!account) {
            throw new common_1.UnauthorizedException('Invalid username or password');
        }
        const user = await this.userRepository.findOne({
            where: { id: account.userId },
        });
        if (!user) {
            throw new common_1.UnauthorizedException('User no longer exists');
        }
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): is_active moved to core.user_accounts -- `account` is
        // already the UserAccount row validateCredentials() fetched above.
        if (!account.isActive) {
            throw new common_1.UnauthorizedException('This account has been deactivated');
        }
        const lastLoginAt = new Date();
        await this.userAccountRepository.update({ userId: user.id }, { lastLoginAt });
        const accessToken = await this.jwtService.signAsync({
            sub: user.id,
        });
        const [roles, permissions, userResponse] = await Promise.all([
            this.permissionsService.getRolesForUser(user.id),
            this.permissionsService.getPermissionCodesForUser(user.id),
            this.buildUserResponse(user),
        ]);
        userResponse.lastLoginAt = lastLoginAt;
        return {
            accessToken,
            user: userResponse,
            roles,
            permissions: Array.from(permissions),
        };
    }
    /**
     * Get the current authenticated user's session information.
     */
    async me(userId) {
        const user = await this.userRepository.findOne({
            where: { id: userId },
        });
        if (!user) {
            throw new common_1.UnauthorizedException('User no longer exists');
        }
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): is_active moved to core.user_accounts.
        const account = await this.userAccountRepository.findOne({
            where: { userId: user.id },
        });
        if (!account?.isActive) {
            throw new common_1.UnauthorizedException('This account has been deactivated');
        }
        const [roles, permissions, userResponse] = await Promise.all([
            this.permissionsService.getRolesForUser(userId),
            this.permissionsService.getPermissionCodesForUser(userId),
            this.buildUserResponse(user),
        ]);
        return {
            user: userResponse,
            roles,
            permissions: Array.from(permissions),
        };
    }
    /**
     * Restore a session from the ems_sso cookie.
     */
    async ssoFromCookie(cookieToken) {
        let payload;
        try {
            payload = await this.jwtService.verifyAsync(cookieToken);
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired session');
        }
        // claude_prompt.txt (v202): a handoff credential must never be
        // accepted as a normal session, cookie-based or not -- see
        // QT_HANDOFF_TOKEN_TYPE's own comment above for why this exists.
        if (payload.type) {
            throw new common_1.UnauthorizedException('Invalid or expired session');
        }
        const user = await this.userRepository.findOne({
            where: { id: payload.sub },
        });
        if (!user) {
            throw new common_1.UnauthorizedException('User no longer exists');
        }
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): is_active/sessions_invalidated_at moved to
        // core.user_accounts.
        const account = await this.userAccountRepository.findOne({
            where: { userId: user.id },
        });
        if (!account?.isActive) {
            throw new common_1.UnauthorizedException('This account has been deactivated');
        }
        // claude_prompt.txt ("v189"): this cookie's own token predates the
        // account's last logout -- reject it exactly like an expired one,
        // same message, so a caller can't distinguish "expired" from
        // "revoked by logout" (neither should be treated differently by any
        // existing caller).
        if (isTokenRevoked(account.sessionsInvalidatedAt, payload.iat)) {
            throw new common_1.UnauthorizedException('Invalid or expired session');
        }
        const [roles, permissions, userResponse] = await Promise.all([
            this.permissionsService.getRolesForUser(user.id),
            this.permissionsService.getPermissionCodesForUser(user.id),
            this.buildUserResponse(user),
        ]);
        return {
            accessToken: cookieToken,
            user: userResponse,
            roles,
            permissions: Array.from(permissions),
        };
    }
    // claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
    // Shared Login Session"): called from AuthController.logout(). Every
    // token issued at or before this moment -- the shared cookie's and any
    // Bearer token any app happens to be holding, EMS's or QT's -- is
    // revoked by isTokenRevoked() above on its next verification, regardless
    // of which app or device holds it. A caller whose own token predates
    // this is naturally rejected the very next time IT tries to use that
    // same token too (logging out "ends your own session everywhere",
    // which is the only sane interpretation of a shared login).
    async invalidateSessions(userId) {
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): sessions_invalidated_at moved to core.user_accounts.
        await this.userAccountRepository.update({ userId }, { sessionsInvalidatedAt: new Date() });
    }
    /**
     * Issue a short-lived, purpose-specific SSO handoff credential for the
     * given (already-authenticated) user, to be exchanged by QT for a
     * normal access token.
     *
     * claude_prompt.txt (v202), Security Requirements: identity comes
     * exclusively from `userId`, which every caller (AuthController.qtHandoff)
     * derives from `@CurrentUser()` -- i.e. from a request that already
     * passed JwtAuthGuard (valid signature, active user, not revoked). This
     * method itself never re-validates any of that and never accepts a
     * caller-supplied id for a different user -- there is no code path here
     * that could mint a session for someone other than the already-verified
     * caller.
     */
    async issueQtHandoffToken(userId) {
        const handoffToken = await this.jwtService.signAsync({ sub: userId, type: exports.QT_HANDOFF_TOKEN_TYPE, jti: (0, node_crypto_1.randomUUID)() }, { expiresIn: QT_HANDOFF_TOKEN_TTL });
        return { handoffToken };
    }
    /**
     * Exchange a handoff credential (minted by issueQtHandoffToken above)
     * for a normal 24h access token/session -- this is what gives QT a
     * fresh 24h session starting from handoff issuance, instead of
     * inheriting whatever was left on EMS's own token (v201's confirmed
     * root cause for "QT session expires earlier than expected").
     */
    async exchangeQtHandoffToken(handoffToken) {
        let payload;
        try {
            payload = await this.jwtService.verifyAsync(handoffToken);
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired handoff token');
        }
        // claude_prompt.txt (v202), Token Compatibility: a normal access token
        // (no `type` claim at all) must never be usable as a handoff
        // credential -- only a token this method itself could have minted.
        if (payload.type !== exports.QT_HANDOFF_TOKEN_TYPE || !payload.jti) {
            throw new common_1.UnauthorizedException('Invalid or expired handoff token');
        }
        // One-time use: see consumedHandoffJtis' own comment above.
        if (pruneAndCheckHandoffReplay(payload.jti, payload.exp * 1000)) {
            throw new common_1.UnauthorizedException('Handoff token already used');
        }
        const user = await this.userRepository.findOne({
            where: { id: payload.sub },
        });
        if (!user) {
            throw new common_1.UnauthorizedException('User no longer exists');
        }
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): is_active/sessions_invalidated_at moved to
        // core.user_accounts.
        const account = await this.userAccountRepository.findOne({
            where: { userId: user.id },
        });
        if (!account?.isActive) {
            throw new common_1.UnauthorizedException('This account has been deactivated');
        }
        // claude_prompt.txt (v202), Approved Session Policy D: a logout that
        // happens in the brief window between mint and exchange must still
        // reject this credential, the same as any other token issued before
        // that moment.
        if (isTokenRevoked(account.sessionsInvalidatedAt, payload.iat)) {
            throw new common_1.UnauthorizedException('Invalid or expired handoff token');
        }
        // claude_prompt.txt (v202), Approved Session Policy A: a freshly
        // signed, plain (no `type`) access token, exactly like login() mints --
        // 24h from right now, not inherited from anything. This is the actual
        // fix for v201's confirmed root cause.
        const accessToken = await this.jwtService.signAsync({ sub: user.id });
        const [roles, permissions, userResponse] = await Promise.all([
            this.permissionsService.getRolesForUser(user.id),
            this.permissionsService.getPermissionCodesForUser(user.id),
            this.buildUserResponse(user),
        ]);
        return {
            accessToken,
            user: userResponse,
            roles,
            permissions: Array.from(permissions),
        };
    }
    /**
     * Verify JWT signature and expiration.
     */
    async verifyAccessToken(token) {
        try {
            return await this.jwtService.verifyAsync(token);
        }
        catch {
            return null;
        }
    }
    /**
     * Get a user by ID.
     */
    async getUserById(id) {
        const user = await this.userRepository.findOne({
            where: { id },
        });
        if (!user) {
            throw new common_1.UnauthorizedException('User not found');
        }
        return this.buildUserResponse(user);
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(user_entity_1.User)),
    __param(1, (0, typeorm_1.InjectRepository)(user_account_entity_1.UserAccount)),
    __param(2, (0, typeorm_1.InjectRepository)(user_profile_entity_1.UserProfile)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.DataSource,
        jwt_1.JwtService,
        permissions_service_1.PermissionsService])
], AuthService);
