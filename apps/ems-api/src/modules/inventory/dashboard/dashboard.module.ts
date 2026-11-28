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
})
export class DashboardModule {}
