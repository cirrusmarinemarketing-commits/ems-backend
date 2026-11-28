import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeaveBalanceAdjustment } from './entities/leave-balance-adjustment.entity';
import { LeaveBalanceAdjustmentController } from './ledger.controller';
import { LeaveBalanceAdjustmentService } from './ledger.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([LeaveBalanceAdjustment, User]), AuthModule],
  controllers: [LeaveBalanceAdjustmentController],
  providers: [LeaveBalanceAdjustmentService],
  exports: [LeaveBalanceAdjustmentService],
})
export class LeaveBalanceAdjustmentModule {}
