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
exports.JwtAuthGuard = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const user_entity_1 = require("../../user-access/entities/user.entity");
const user_account_entity_1 = require("../../user-access/entities/user-account.entity");
const auth_service_1 = require("../auth.service");
let JwtAuthGuard = class JwtAuthGuard {
    constructor(jwtService, userRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const authHeader = request.headers['authorization'];
        if (!authHeader?.startsWith('Bearer ')) {
            throw new common_1.UnauthorizedException('Missing bearer token', { errorCode: 'AUTHENTICATION_REQUIRED' });
        }
        const token = authHeader.slice('Bearer '.length);
        let payload;
        try {
            payload = await this.jwtService.verifyAsync(token);
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid or expired token', { errorCode: 'AUTHENTICATION_REQUIRED' });
        }
        if (!payload?.sub) {
            throw new common_1.UnauthorizedException('Invalid token payload', { errorCode: 'AUTHENTICATION_REQUIRED' });
        }
        // claude_prompt.txt (v202 -- "Secure SSO Handoff & Session Lifecycle
        // Implementation"): a purpose-specific credential (e.g. the QT SSO
        // handoff token minted by AuthService.issueQtHandoffToken(), carrying
        // `type: 'qt_handoff'`) must never be usable as a normal API access
        // token -- every protected route in both EMS and QT goes through this
        // one guard, so this is the one place that makes that true globally. A
        // plain access token (login, or the fresh one exchangeQtHandoffToken()
        // mints) carries no `type` claim at all and is unaffected.
        if (payload.type) {
            throw new common_1.UnauthorizedException('Invalid or expired token', { errorCode: 'AUTHENTICATION_REQUIRED' });
        }
        const user = await this.userRepository.findOne({
            where: { id: payload.sub },
        });
        if (!user) {
            throw new common_1.UnauthorizedException('User no longer exists', { errorCode: 'AUTHENTICATION_REQUIRED' });
        }
        // claude_prompt.txt ("update the backend code so it matches this
        // schema"): is_active/sessions_invalidated_at moved to
        // core.user_accounts (see UserAccount entity) -- fetched via this
        // repository's own manager rather than a new constructor dependency,
        // so this guard's existing (JwtService, Repository<User>) shape is
        // unchanged.
        const account = await this.userRepository.manager
            .getRepository(user_account_entity_1.UserAccount)
            .findOne({ where: { userId: user.id } });
        if (!account || !account.isActive) {
            throw new common_1.UnauthorizedException('This account has been deactivated', { errorCode: 'AUTHENTICATION_REQUIRED' });
        }
        // claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
        // Shared Login Session"): this token was issued before the account's
        // last logout -- every protected route in BOTH EMS and QT goes through
        // this one guard, so this is what actually makes "logout invalidates
        // the shared session, not just local frontend state" true for a
        // Bearer-held token, not only for the cookie-based bridge
        // (ssoFromCookie() carries the matching check for that path).
        if ((0, auth_service_1.isTokenRevoked)(account.sessionsInvalidatedAt, payload.iat)) {
            throw new common_1.UnauthorizedException('Invalid or expired token', { errorCode: 'AUTHENTICATION_REQUIRED' });
        }
        request.user = user;
        return true;
    }
};
exports.JwtAuthGuard = JwtAuthGuard;
exports.JwtAuthGuard = JwtAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, typeorm_1.InjectRepository)(user_entity_1.User)),
    __metadata("design:paramtypes", [jwt_1.JwtService,
        typeorm_2.Repository])
], JwtAuthGuard);
