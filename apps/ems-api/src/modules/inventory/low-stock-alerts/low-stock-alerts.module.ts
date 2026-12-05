import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { DashboardModule } from '../dashboard/dashboard.module';
import { LowStockAlertsController } from './low-stock-alerts.controller';
import { LowStockAlertsService } from './low-stock-alerts.service';
import { LowStockAlertScheduler } from './low-stock-alert.scheduler';
import { LowStockAlertEmailService, LOW_STOCK_ALERT_TRANSPORTER } from './low-stock-alert-email.service';
import { LowStockAlertReportService } from './low-stock-alert-report.service';
import { LowStockAlertConfig } from './low-stock-alert.config';
import { LowStockAlertRecipient } from './entities/low-stock-alert-recipient.entity';
import { LowStockAlertSettings } from './entities/low-stock-alert-settings.entity';
import { LowStockAlertState } from './entities/low-stock-alert-state.entity';
import { LowStockAlertLog } from './entities/low-stock-alert-log.entity';

// claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation",
// "§8 Module Architecture"): the real nodemailer SMTP transporter is
// built here, once, from LowStockAlertConfig -- the one place this
// feature actually depends on a live SMTP server. LowStockAlertEmailService
// itself only depends on the LOW_STOCK_ALERT_TRANSPORTER token's shape
// (sendMail()), so a test can provide a fake transporter instead of
// importing this module at all (see
// low-stock-alerts.integration.spec.ts).
@Module({
  imports: [
    TypeOrmModule.forFeature([User, LowStockAlertRecipient, LowStockAlertSettings, LowStockAlertState, LowStockAlertLog]),
    AuthModule,
    DashboardModule,
  ],
  controllers: [LowStockAlertsController],
  providers: [
    LowStockAlertsService,
    LowStockAlertScheduler,
    LowStockAlertEmailService,
    LowStockAlertReportService,
    LowStockAlertConfig,
    {
      provide: LOW_STOCK_ALERT_TRANSPORTER,
      inject: [LowStockAlertConfig],
      // NestJS instantiates providers eagerly at application bootstrap --
      // if SMTP_* is unset (as it currently is in this project's own
      // .env), letting LowStockAlertConfig's getters throw HERE would
      // crash the whole app on startup/nodemon-reload, not just this one
      // feature ("never stop or restart the user's processes" --
      // crashing it as a side effect of adding this module would violate
      // that just as much as stopping it directly). The config getters
      // are therefore only read inside the try block below, at factory-
      // construction time but caught immediately: a missing/invalid SMTP
      // configuration yields a stub transporter whose sendMail() always
      // rejects with the exact same clear error message, surfaced through
      // LowStockAlertEmailService's own try/catch as a normal failed
      // delivery result the first time anything actually tries to send --
      // never as an app crash, and never silently reported as success.
      useFactory: (config: LowStockAlertConfig): Transporter => {
        try {
          return nodemailer.createTransport({
            host: config.smtpHost,
            port: config.smtpPort,
            secure: config.smtpSecure,
            auth: { user: config.smtpUser, pass: config.smtpPassword },
          });
        } catch (error) {
          const message = (error as Error).message;
          return { sendMail: async () => Promise.reject(new Error(message)) } as unknown as Transporter;
        }
      },
    },
  ],
})
export class LowStockAlertsModule {}
