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
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const auth_service_1 = require("./auth.service");
const login_dto_1 = require("./dto/login.dto");
const qt_handoff_exchange_dto_1 = require("./dto/qt-handoff-exchange.dto");
const jwt_auth_guard_1 = require("./guards/jwt-auth.guard");
const current_user_decorator_1 = require("./decorators/current-user.decorator");
const user_entity_1 = require("../user-access/entities/user.entity");
const SSO_COOKIE_NAME = 'ems_sso';
const SSO_COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
function ssoCookieOptions() {
    return {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        domain: process.env.SSO_COOKIE_DOMAIN || undefined,
    };
}
function readCookie(header, name) {
    if (!header)
        return null;
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1)
            continue;
        if (part.slice(0, idx).trim() !== name)
            continue;
        const raw = part.slice(idx + 1).trim();
        return raw ? decodeURIComponent(raw) : null;
    }
    return null;
}
let AuthController = class AuthController {
    constructor(authService) {
        this.authService = authService;
    }
    /**
     * Login
     */
    async login(dto, res) {
        const result = await this.authService.login(dto);
        res.cookie(SSO_COOKIE_NAME, result.accessToken, {
            ...ssoCookieOptions(),
            maxAge: SSO_COOKIE_MAX_AGE_MS,
        });
        return result;
    }
    /**
     * Restore session using SSO cookie.
     */
    async sso(req, res) {
        const token = readCookie(req.headers.cookie, SSO_COOKIE_NAME);
        if (!token) {
            throw new common_1.UnauthorizedException('No session');
        }
        try {
            return await this.authService.ssoFromCookie(token);
        }
        catch (err) {
            res.clearCookie(SSO_COOKIE_NAME, ssoCookieOptions());
            throw err;
        }
    }
    /**
     * claude_prompt.txt (v202 -- "Secure SSO Handoff & Session Lifecycle
     * Implementation"): mint a short-lived, purpose-specific SSO handoff
     * credential for the caller EMS's own nav already authenticated via
     * JwtAuthGuard -- `@CurrentUser()` is the ONLY source of identity here,
     * never a body/query param, so this can never mint a session for anyone
     * other than whoever's Bearer token is already valid, active, and not
     * revoked on this exact request.
     */
    async qtHandoff(user) {
        return this.authService.issueQtHandoffToken(user.id);
    }
    /**
     * claude_prompt.txt (v202): QT exchanges the handoff credential above
     * for a normal 24h access token. Deliberately unguarded by
     * JwtAuthGuard -- the caller has no ordinary access token yet at this
     * point, only the handoff credential itself, which this validates
     * directly (signature, expiry, purpose claim, replay, user
     * active/not-revoked) inside AuthService.exchangeQtHandoffToken(). Also
     * plants the shared `ems_sso` cookie from the freshly minted token, the
     * same way login() does -- so a tab that just completed this handoff
     * leaves the browser's shared cookie in sync with the new session too,
     * not just this tab's own sessionStorage.
     */
    async qtHandoffExchange(dto, res) {
        const result = await this.authService.exchangeQtHandoffToken(dto.token);
        res.cookie(SSO_COOKIE_NAME, result.accessToken, {
            ...ssoCookieOptions(),
            maxAge: SSO_COOKIE_MAX_AGE_MS,
        });
        return result;
    }
    /**
     * Logout.
     *
     * claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
     * Shared Login Session"): previously cleared only the cookie on the
     * calling browser -- the JWT itself was never revoked, so an app
     * already holding a copy of the token in its own storage (QT's
     * sessionStorage, or EMS's localStorage) kept working on it for the
     * rest of its 24h lifetime regardless. Now identifies the caller from
     * whichever of the cookie/Bearer header is present (same precedence as
     * me() below) and calls invalidateSessions() so EVERY token issued
     * before this moment -- cookie or Bearer, EMS's copy or QT's -- is
     * rejected on its next use (JwtAuthGuard / ssoFromCookie). No
     * identifiable session (already logged out, or never had one) is a
     * harmless no-op: there's nothing to invalidate, and the response is
     * unchanged either way.
     */
    async logout(req, res) {
        const cookieToken = readCookie(req.headers.cookie, SSO_COOKIE_NAME);
        const authHeader = req.headers.authorization;
        const bearerToken = authHeader?.startsWith('Bearer ')
            ? authHeader.slice('Bearer '.length)
            : null;
        const payload = (cookieToken && (await this.authService.verifyAccessToken(cookieToken))) ||
            (bearerToken && (await this.authService.verifyAccessToken(bearerToken))) ||
            null;
        if (payload?.sub) {
            await this.authService.invalidateSessions(payload.sub);
        }
        res.clearCookie(SSO_COOKIE_NAME, ssoCookieOptions());
        return { ok: true };
    }
    /**
     * Get current authenticated user.
     * Also restores the SSO cookie when necessary.
     */
    async me(user, req, res) {
        const existingCookie = readCookie(req.headers.cookie, SSO_COOKIE_NAME);
        const existingValid = existingCookie
            ? await this.authService.verifyAccessToken(existingCookie)
            : null;
        if (!existingValid) {
            const authHeader = req.headers.authorization;
            const bearerToken = authHeader?.startsWith('Bearer ')
                ? authHeader.slice('Bearer '.length)
                : null;
            if (bearerToken) {
                const payload = await this.authService.verifyAccessToken(bearerToken);
                const maxAge = payload
                    ? payload.exp * 1000 - Date.now()
                    : 0;
                if (maxAge > 0) {
                    res.cookie(SSO_COOKIE_NAME, bearerToken, {
                        ...ssoCookieOptions(),
                        maxAge,
                    });
                }
            }
        }
        return this.authService.me(user.id);
    }
    /**
     * Get user by ID.
     */
    async getUserById(id) {
        return this.authService.getUserById(id);
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, common_1.Post)('login'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [login_dto_1.LoginDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    (0, common_1.Get)('sso'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "sso", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)('qt-handoff'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "qtHandoff", null);
__decorate([
    (0, common_1.Post)('qt-handoff/exchange'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [qt_handoff_exchange_dto_1.QtHandoffExchangeDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "qtHandoffExchange", null);
__decorate([
    (0, common_1.Post)('logout'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)('me'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "me", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)('users/:id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "getUserById", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [auth_service_1.AuthService])
], AuthController);
