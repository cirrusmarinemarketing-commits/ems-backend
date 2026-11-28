import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClockAttendance } from './entities/clock-attendance.entity';
import { AttendanceRecord } from '../entities/attendance-record.entity';
import { ClockAttendanceController } from './clock.controller';
import { ClockAttendanceService } from './clock.service';
import { WorkingScheduleModule } from '../../working-schedules/working-schedules.module';
import { WorkSession } from '../../work-sessions/entities/work-session.entity';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  // AttendanceRecord is registered directly here (not via
  // AttendanceRecordModule) to avoid a circular import --
  // AttendanceRecordModule already imports this module. See
  // ClockAttendanceService for why this module writes the derived daily
  // summary directly instead of going through AttendanceRecordService
  // (which stays read-only from the API's perspective).
  //
  // [Clock Out vs open Work Session] WorkSession is registered as a bare
  // entity (not by importing WorkSessionModule) so ClockAttendanceService
  // can check "does this employee have an open Job Work Session" --
  // WorkSessionModule already imports ClockAttendanceModule (for the
  // reverse "is the employee clocked in today" check-in precondition), so
  // importing WorkSessionModule back here would be circular. Same
  // avoidance pattern already established in work-orders.module.ts/
  // work-assignments.module.ts.
  // AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
  // own User repository dependency in this module, same pattern as
  // work-orders.module.ts. [Phase 1 -- Attendance Identity Refactoring,
  // claude_prompt.txt] TeamMemberModule removed -- ClockAttendanceController
  // now resolves "who is the caller" from the authenticated user.id
  // directly, no TeamMember lookup needed.
  imports: [TypeOrmModule.forFeature([ClockAttendance, AttendanceRecord, WorkSession, User]), WorkingScheduleModule, AuthModule],
  controllers: [ClockAttendanceController],
  providers: [ClockAttendanceService],
  exports: [ClockAttendanceService],
})
export class ClockAttendanceModule {}
