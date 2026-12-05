import { Inject, Injectable } from '@nestjs/common';
import type { Transporter } from 'nodemailer';
import { LowStockAlertConfig } from './low-stock-alert.config';

export const LOW_STOCK_ALERT_TRANSPORTER = 'LOW_STOCK_ALERT_TRANSPORTER';

export type LowStockAlertEmailResult = { recipientEmail: string; success: true } | { recipientEmail: string; success: false; errorMessage: string };

// claude_prompt.txt ("v235"): thin wrapper around an injected nodemailer
// Transporter -- the transporter itself is provided by
// LowStockAlertsModule (real SMTP in production, a hand-written fake in
// tests, same dependency-injection boundary this codebase already uses
// for its DataSource/Repository injections elsewhere). Each recipient
// gets its OWN separate sendMail() call, not one call with multiple "to"
// addresses -- required so one recipient's failure (§6's partial-failure
// example) can never block or be conflated with another's.
@Injectable()
export class LowStockAlertEmailService {
  constructor(
    @Inject(LOW_STOCK_ALERT_TRANSPORTER) private readonly transporter: Transporter,
    private readonly config: LowStockAlertConfig,
  ) {}

  // claude_prompt.txt ("v235", "Do not silently report failed delivery as
  // successful"): any throw from transporter.sendMail() is caught here
  // and reported as success: false with the real error's message -- the
  // caller (LowStockAlertsService) never has to guess whether a result
  // actually reflects what happened.
  async sendReportEmail(
    recipientEmail: string,
    subject: string,
    html: string,
    attachments: { filename: string; content: Buffer; contentType: string }[],
  ): Promise<LowStockAlertEmailResult> {
    try {
      await this.transporter.sendMail({
        from: this.config.smtpFrom,
        to: recipientEmail,
        subject,
        html,
        attachments,
      });
      return { recipientEmail, success: true };
    } catch (error) {
      return { recipientEmail, success: false, errorMessage: (error as Error).message };
    }
  }
}
