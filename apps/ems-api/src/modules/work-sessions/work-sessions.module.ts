import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkSession } from './entities/work-session.entity';
import { WorkSessionSegment } from './entities/work-session-segment.entity';
import { WorkSessionController } from './work-sessions.controller';
import { WorkSessionService } from './work-sessions.service';
import { WorkOrderModule } from '../work-orders/work-orders.module';
import { ScheduledJobModule } from '../work-orders/scheduling/scheduling.module';
import { DeviceScansModule } from '../device-scans/device-scans.module';
import { ProjectsModule } from '../projects/projects.module';
import { WorkAssignmentModule } from '../work-assignments/work-assignments.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// [§35] WorkOrderModule/ScheduledJobModule imported so WorkSessionService
// can apply the confirmed job status to whichever job the session targets
// -- "update the job status after Job Check-out" (moved to the separate
// confirm-job-status step, see confirmJobStatus()). [Selection lists --
// item 5] ProjectsModule imported so check-in can also reject a completed
// Project target, symmetric with the existing completed-Work-Order check.
// None of these import WorkSessionModule back, so this introduces no
// circular dependency.
// [Technician two-layer check-in flow audit/fix, claude_prompt.txt]
// ClockAttendanceModule REMOVED -- the Background section's target flow
// replaces the old "Employee Attendance clock-in is a prerequisite for Job
// Check-in" gate (ClockAttendanceService.isCurrentlyClockedInToday, which
// read hr.clock_attendance -- the web attendance layer, now disabled) with
// a Layer-1 hr.device_scans check instead (DeviceScansModule, below).
// [Phase 1 -- Attendance Identity Refactoring, claude_prompt.txt]
// TeamMemberModule removed -- the controller now resolves "who is the
// caller" from the authenticated user.id directly. WorkAssignmentModule/
// AuthModule stay (still needed for "what are they assigned to" and
// JwtAuthGuard's own User repository dependency). TypeOrmModule.forFeature
// ([User]) here too, same pattern as every other guarded module in this
// codebase.
@Module({
  imports: [
    TypeOrmModule.forFeature([WorkSession, WorkSessionSegment, User]),
    WorkOrderModule,
    ScheduledJobModule,
    DeviceScansModule,
    ProjectsModule,
    WorkAssignmentModule,
    AuthModule,
  ],
  controllers: [WorkSessionController],
  providers: [WorkSessionService],
  exports: [WorkSessionService],
})
export class WorkSessionModule {}
