import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation",
// "Email Infrastructure"): same @nestjs/config wrapper-class convention
// this codebase already established in
// attendance-photo-upload.config.ts -- "Read SMTP credentials and sender
// configuration from environment variables... Fail clearly when SMTP
// configuration is missing" -- credentials have no sensible default, so
// (unlike AttendancePhotoUploadConfig's own numeric tunables) every
// getter here throws rather than silently defaulting when its variable is
// unset.
@Injectable()
export class LowStockAlertConfig {
  constructor(private readonly configService: ConfigService) {}

  private requireString(key: string): string {
    const value = this.configService.get<string>(key);
    if (value === undefined || value === null || value === '') {
      throw new Error(`Missing required SMTP configuration: ${key} is not set.`);
    }
    return value;
  }

  get smtpHost(): string {
    return this.requireString('SMTP_HOST');
  }

  get smtpPort(): number {
    const raw = this.requireString('SMTP_PORT');
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw new Error(`Invalid configuration value for SMTP_PORT: must be a positive number, got "${raw}".`);
    }
    return parsed;
  }

  get smtpSecure(): boolean {
    return this.requireString('SMTP_SECURE').toLowerCase() === 'true';
  }

  get smtpUser(): string {
    return this.requireString('SMTP_USER');
  }

  get smtpPassword(): string {
    return this.requireString('SMTP_PASSWORD');
  }

  get smtpFrom(): string {
    return this.requireString('SMTP_FROM');
  }
}
