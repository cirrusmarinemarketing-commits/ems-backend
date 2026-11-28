import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AutoCloseSessionsTask } from './auto-close-sessions.task';
import { AutoCloseSessionsController } from './auto-close-sessions.controller';
import { WorkSessionModule } from '../work-sessions.module';
import { WorkingScheduleModule } from '../../working-schedules/working-schedules.module';
import { TechnicianReportModule } from '../../technician-reports/technician-reports.module';
import { ClockAttendanceModule } from '../../attendance/clock/clock.module';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// A separate module from WorkSessionModule on purpose: TechnicianReportModule
// already imports WorkSessionModule (to validate/resolve the session a
// report links to), so this task -- which needs BOTH WorkSessionService and
// TechnicianReportService -- importing TechnicianReportModule FROM
// WorkSessionModule would be a real circular module dependency. Sitting
// beside both instead (only app.module.ts registers this one directly)
// avoids the cycle entirely rather than reaching for forwardRef().
//
// TypeOrmModule.forFeature([User]) here too -- JwtAuthGuard (from
// AuthModule) needs @InjectRepository(User) resolvable in whichever module
// actually instantiates it via @UseGuards(); AuthModule doesn't export
// TypeOrmModule, so every consumer re-declares it (same pattern as every
// other guarded module in this app -- confirmed live: omitting this threw
// "Nest can't resolve dependencies of the JwtAuthGuard... UserRepository").
// [Fix check-in/check-out audit findings] ClockAttendanceModule added so
// this task can couple its own stale-Work-Session close to the same
// employee/day's stale Employee Attendance clock-in. No new circular risk:
// ClockAttendanceModule's own imports (WorkingScheduleModule, AuthModule,
// TeamMemberModule) don't reach back into WorkSessionModule/
// TechnicianReportModule/this module.
@Module({
  imports: [TypeOrmModule.forFeature([User]), WorkSessionModule, WorkingScheduleModule, TechnicianReportModule, ClockAttendanceModule, AuthModule],
  controllers: [AutoCloseSessionsController],
  providers: [AutoCloseSessionsTask],
  exports: [AutoCloseSessionsTask],
})
export class AutoCloseSessionsModule {}
