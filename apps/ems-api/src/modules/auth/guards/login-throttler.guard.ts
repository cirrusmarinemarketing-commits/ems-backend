import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

// Tracks by the real client IP behind Cloudflare, falling back to the socket IP.
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const cf = req.headers?.['cf-connecting-ip'];
    const ip = (Array.isArray(cf) ? cf[0] : cf) || req.ip || req.socket?.remoteAddress;
    return String(ip ?? 'unknown');
  }
}
