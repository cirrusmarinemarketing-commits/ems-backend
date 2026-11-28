
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User } from '../../user-access/entities/user.entity';
import { UserAccount } from '../../user-access/entities/user-account.entity';
import { isTokenRevoked } from '../auth.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const authHeader: string | undefined =
      request.headers['authorization'];

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token', { errorCode: 'AUTHENTICATION_REQUIRED' });
    }

    const token = authHeader.slice('Bearer '.length);

    let payload: { sub: string; iat?: number; type?: string };

    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token', { errorCode: 'AUTHENTICATION_REQUIRED' });
    }

    if (!payload?.sub) {
      throw new UnauthorizedException('Invalid token payload', { errorCode: 'AUTHENTICATION_REQUIRED' });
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
      throw new UnauthorizedException('Invalid or expired token', { errorCode: 'AUTHENTICATION_REQUIRED' });
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists', { errorCode: 'AUTHENTICATION_REQUIRED' });
    }

    // claude_prompt.txt ("update the backend code so it matches this
    // schema"): is_active/sessions_invalidated_at moved to
    // core.user_accounts (see UserAccount entity) -- fetched via this
    // repository's own manager rather than a new constructor dependency,
    // so this guard's existing (JwtService, Repository<User>) shape is
    // unchanged.
    const account = await this.userRepository.manager
      .getRepository(UserAccount)
      .findOne({ where: { userId: user.id } });

    if (!account || !account.isActive) {
      throw new UnauthorizedException(
        'This account has been deactivated',
        { errorCode: 'AUTHENTICATION_REQUIRED' },
      );
    }

    // claude_prompt.txt ("v189 -- Unified EMS & Quotation Authentication /
    // Shared Login Session"): this token was issued before the account's
    // last logout -- every protected route in BOTH EMS and QT goes through
    // this one guard, so this is what actually makes "logout invalidates
    // the shared session, not just local frontend state" true for a
    // Bearer-held token, not only for the cookie-based bridge
    // (ssoFromCookie() carries the matching check for that path).
    if (isTokenRevoked(account.sessionsInvalidatedAt, payload.iat)) {
      throw new UnauthorizedException('Invalid or expired token', { errorCode: 'AUTHENTICATION_REQUIRED' });
    }

    request.user = user;

    return true;
  }
}
