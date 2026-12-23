
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { QtHandoffExchangeDto } from './dto/qt-handoff-exchange.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { LoginThrottlerGuard } from './guards/login-throttler.guard';
import { PermissionGuard } from './guards/permission.guard';
import { RequirePermission } from './decorators/require-permission.decorator';
import { CurrentUser } from './decorators/current-user.decorator';

import { User } from '../user-access/entities/user.entity';

const SSO_COOKIE_NAME = 'ems_sso';
const SSO_COOKIE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function ssoCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    domain: process.env.SSO_COOKIE_DOMAIN || undefined,
  };
}

function readCookie(
  header: string | undefined,
  name: string,
): string | null {
  if (!header) return null;

  for (const part of header.split(';')) {
    const idx = part.indexOf('=');

    if (idx === -1) continue;

    if (part.slice(0, idx).trim() !== name) continue;

    const raw = part.slice(idx + 1).trim();

    return raw ? decodeURIComponent(raw) : null;
  }

  return null;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  /**
   * Login
   */
  @UseGuards(LoginThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto);

    res.cookie(
      SSO_COOKIE_NAME,
      result.accessToken,
      {
        ...ssoCookieOptions(),
        maxAge: SSO_COOKIE_MAX_AGE_MS,
      },
    );

    return result;
  }

  /**
   * Restore session using SSO cookie.
   */
  @Get('sso')
  async sso(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = readCookie(
      req.headers.cookie,
      SSO_COOKIE_NAME,
    );

    if (!token) {
      throw new UnauthorizedException('No session');
    }

    try {
      return await this.authService.ssoFromCookie(token);
    } catch (err) {
      res.clearCookie(
        SSO_COOKIE_NAME,
        ssoCookieOptions(),
      );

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
  @UseGuards(JwtAuthGuard)
  @Post('qt-handoff')
  async qtHandoff(
    @CurrentUser() user: User,
  ) {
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
  @UseGuards(LoginThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('qt-handoff/exchange')
  async qtHandoffExchange(
    @Body() dto: QtHandoffExchangeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.exchangeQtHandoffToken(dto.token);

    res.cookie(
      SSO_COOKIE_NAME,
      result.accessToken,
      {
        ...ssoCookieOptions(),
        maxAge: SSO_COOKIE_MAX_AGE_MS,
      },
    );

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
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookieToken = readCookie(req.headers.cookie, SSO_COOKIE_NAME);
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length)
      : null;

    const payload =
      (cookieToken && (await this.authService.verifyAccessToken(cookieToken))) ||
      (bearerToken && (await this.authService.verifyAccessToken(bearerToken))) ||
      null;

    if (payload?.sub) {
      await this.authService.invalidateSessions(payload.sub);
    }

    res.clearCookie(
      SSO_COOKIE_NAME,
      ssoCookieOptions(),
    );

    return { ok: true };
  }

  /**
   * Get current authenticated user.
   * Also restores the SSO cookie when necessary.
   */
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(
    @CurrentUser() user: User,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const existingCookie = readCookie(
      req.headers.cookie,
      SSO_COOKIE_NAME,
    );

    const existingValid = existingCookie
      ? await this.authService.verifyAccessToken(existingCookie)
      : null;

    if (!existingValid) {
      const authHeader = req.headers.authorization;

      const bearerToken = authHeader?.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length)
        : null;

      if (bearerToken) {
        const payload =
          await this.authService.verifyAccessToken(bearerToken);

        const maxAge = payload
          ? payload.exp * 1000 - Date.now()
          : 0;

        if (maxAge > 0) {
          res.cookie(
            SSO_COOKIE_NAME,
            bearerToken,
            {
              ...ssoCookieOptions(),
              maxAge,
            },
          );
        }
      }
    }

    return this.authService.me(user.id);
  }

  /**
   * Get user by ID.
   */
  // [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
  // Finding 1, CRITICAL] This route had only JwtAuthGuard -- no
  // PermissionGuard, no @RequirePermission at all -- so ANY authenticated
  // user of any role (Technician/Staff/Viewer included) could fetch any
  // other employee's full PII (email/phone/address/city/country/
  // employeeCode/accessScope/lastLoginAt via buildUserResponse(), the same
  // shape /auth/me returns) by supplying an arbitrary user id. Confirmed
  // unused by both Flutter and the Web app (grepped both, zero call
  // sites) -- fixed by gating on the existing `user_access.read`
  // permission, the exact code the equivalent admin lookup
  // (`GET /user-access/users/:id/details`) already uses for the same
  // "look up an arbitrary user by id" operation, confirmed not held by
  // Staff or Viewer.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get('users/:id')
  async getUserById(
    @Param('id') id: string,
  ) {
    return this.authService.getUserById(id);
  }
}
