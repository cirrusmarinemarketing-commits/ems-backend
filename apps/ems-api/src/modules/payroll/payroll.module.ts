import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollRecord } from './entities/payroll-record.entity';
import { PayrollRecordController } from './payroll.controller';
import { PayrollRecordService } from './payroll.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { CompensationModule } from '../compensation/compensation.module';
import { TeamMemberModule } from '../team-members/team-members.module';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts. CompensationModule/TeamMemberModule added for the
// Flutter-compatibility routes (`GET /payroll/employees`, `PATCH
// /payroll/employees/:employeeId/rate` -- Employee Salary Data Migration,
// Backend API and Authorization, claude_prompt.txt) -- these reuse
// CompensationService/TeamMemberService rather than reimplementing
// employee-roster or salary-history logic here.
@Module({
  imports: [TypeOrmModule.forFeature([PayrollRecord, User]), AuthModule, CompensationModule, TeamMemberModule],
  controllers: [PayrollRecordController],
  providers: [PayrollRecordService],
  exports: [PayrollRecordService],
})
export class PayrollRecordModule {}
