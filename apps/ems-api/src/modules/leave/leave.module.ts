import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeaveRequest } from './entities/leave-request.entity';
import { LeaveRequestController } from './leave.controller';
import { LeaveRequestService } from './leave.service';
import { LeaveBalanceModule } from './balances/balances.module';
import { LeaveBalanceAdjustmentModule } from './ledger/ledger.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts.
@Module({
  imports: [TypeOrmModule.forFeature([LeaveRequest, User]), LeaveBalanceModule, LeaveBalanceAdjustmentModule, AuthModule],
  controllers: [LeaveRequestController],
  providers: [LeaveRequestService],
  exports: [LeaveRequestService],
})
export class LeaveRequestModule {}
