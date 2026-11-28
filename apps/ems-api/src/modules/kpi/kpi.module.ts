import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KpiGoal } from './entities/kpi-goal.entity';
import { KpiGoalController } from './kpi.controller';
import { KpiGoalService } from './kpi.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([KpiGoal, User]), AuthModule],
  controllers: [KpiGoalController],
  providers: [KpiGoalService],
  exports: [KpiGoalService],
})
export class KpiGoalModule {}
