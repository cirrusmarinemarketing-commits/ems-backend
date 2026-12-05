import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { AuthModule } from '../../auth/auth.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../../user-access/entities/user.entity';
import { RequestExpiryModule } from '../request-expiry/request-expiry.module';

@Module({
  imports: [TypeOrmModule.forFeature([User]), AuthModule, RequestExpiryModule],
  controllers: [DashboardController],
  providers: [DashboardService],
  // claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation"):
  // exported so LowStockAlertsModule can inject the existing
  // DashboardService and reuse its getLowStockItems() rather than
  // redefining the low-stock calculation.
  exports: [DashboardService],
})
export class DashboardModule {}
