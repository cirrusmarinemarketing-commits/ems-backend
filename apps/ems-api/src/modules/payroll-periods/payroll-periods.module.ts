import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollPeriod } from './entities/payroll-period.entity';
import { PayrollRecord } from '../payroll/entities/payroll-record.entity';
import { PayrollLineItem } from '../payroll-line-items/entities/payroll-line-item.entity';
import { PayrollCalculationSnapshot } from '../payroll-calculation-snapshots/entities/payroll-calculation-snapshot.entity';
import { AttendanceRecord } from '../attendance/entities/attendance-record.entity';
import { PayrollPeriodController } from './payroll-periods.controller';
import { PayrollPeriodService } from './payroll-periods.service';
import { TeamMemberModule } from '../team-members/team-members.module';
import { CompensationModule } from '../compensation/compensation.module';
import { PayrollComponentModule } from '../payroll-components/payroll-components.module';
import { WorkingScheduleModule } from '../working-schedules/working-schedules.module';
import { PayrollPolicyModule } from '../payroll-policy/payroll-policy.module';
import { LeaveRequestModule } from '../leave/leave.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

@Module({
  // PayrollRecord/PayrollLineItem/PayrollCalculationSnapshot/AttendanceRecord
  // are registered directly (not via their own feature modules) so the
  // calculate/review/approve/pay cascades can run inside a single
  // DataSource transaction spanning all of them -- see PayrollPeriodService.
  // AttendanceRecord (§33) replaces WorkSession as the actual/overtime-hours
  // source -- see PayrollPeriodService.calculate()'s comment for why.
  // AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
  // own User repository dependency in this module, same pattern as
  // work-orders.module.ts.
  imports: [
    TypeOrmModule.forFeature([PayrollPeriod, PayrollRecord, PayrollLineItem, PayrollCalculationSnapshot, AttendanceRecord, User]),
    TeamMemberModule,
    CompensationModule,
    PayrollComponentModule,
    WorkingScheduleModule,
    PayrollPolicyModule,
    LeaveRequestModule,
    AuthModule,
  ],
  controllers: [PayrollPeriodController],
  providers: [PayrollPeriodService],
  exports: [PayrollPeriodService],
})
export class PayrollPeriodModule {}
