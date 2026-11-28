import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CostProfitController } from './cost-profit.controller';
import { CostProfitService } from './cost-profit.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// JwtAuthGuard needs its own UserRepository resolvable in THIS module's
// injector context, not just AuthModule's -- same TypeOrmModule.forFeature
// duplication quotations.module.ts already carries for the same reason.
@Module({
  imports: [TypeOrmModule.forFeature([User]), AuthModule],
  controllers: [CostProfitController],
  providers: [CostProfitService],
})
export class ReportsModule {}
