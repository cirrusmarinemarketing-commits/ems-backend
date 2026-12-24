import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { CostControlController } from './cost-control.controller';
import { CostControlService } from './cost-control.service';

// Same guard wiring as ReportsModule: JwtAuthGuard needs a User repository in this module's injector.
@Module({
  imports: [TypeOrmModule.forFeature([User]), AuthModule],
  controllers: [CostControlController],
  providers: [CostControlService],
})
export class CostControlModule {}
