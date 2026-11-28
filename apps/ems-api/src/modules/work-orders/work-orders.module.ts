import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkOrder } from './entities/work-order.entity';
import { WorkOrderController } from './work-orders.controller';
import { WorkOrderService } from './work-orders.service';
import { ScheduledJobModule } from './scheduling/scheduling.module';
import { WorkSession } from '../work-sessions/entities/work-session.entity';
import { WorkProgressUpdate } from '../work-progress/entities/work-progress-update.entity';
import { TeamMemberModule } from '../team-members/team-members.module';
import { TeamMember } from '../team-members/entities/team-member.entity';
import { WorkAssignmentModule } from '../work-assignments/work-assignments.module';
import { WorkAssignment } from '../work-assignments/entities/work-assignment.entity';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// [Inventory addendum] work-orders/parts (work_order_parts) removed --
// superseded by the top-level JobPartModule (operations.job_parts), wired
// into AppModule directly since a job_parts line can belong to a work order,
// a technician report, or both.
//
// [Work Order lifecycle] WorkSession/WorkProgressUpdate are registered here
// as ENTITIES (TypeOrmModule.forFeature), not by importing
// WorkSessionModule/WorkProgressModule -- WorkSessionService already
// imports WorkOrderModule (to apply checkout job-status), so importing
// either of those modules back here would be a circular module
// dependency. WorkOrderService only needs read-only repository access to
// check "does this Work Order have an open session" / "what was its last
// reported progress", so a bare entity registration is enough and avoids
// forwardRef() entirely.
//
// [Work Order visibility fix] TeamMemberModule/WorkAssignmentModule/
// AuthModule are added so the controller can resolve "who is the caller"
// and "what are they assigned to" -- WorkAssignmentModule registers WorkOrder
// only as a bare entity (see work-assignments.module.ts), never imports this
// module back, so this stays a one-directional dependency, not a cycle.
// AuthModule doesn't export TypeOrmModule, so User is separately registered
// here too, exactly as TechnicianReportModule already does for the same
// guard (JwtAuthGuard needs its own User repository binding in every
// consumer module).
//
// [Multi-technician assignment] WorkAssignment/TeamMember are ALSO
// registered as bare entities (not just imported via their modules) so
// WorkOrderService itself can read/write hr.work_assignments directly --
// batched "attach the assigned technicians to every Work Order in this
// list" on every read, and "reconcile this Work Order's assignments to
// exactly this set of team member ids" on create/update. Same bare-entity
// pattern already used for WorkSession/WorkProgressUpdate above, for the
// same reason: WorkAssignmentModule/TeamMemberModule already import each
// other in ways that would make a full module import circular from here.
@Module({
  imports: [
    TypeOrmModule.forFeature([WorkOrder, WorkSession, WorkProgressUpdate, User, WorkAssignment, TeamMember]),
    ScheduledJobModule,
    TeamMemberModule,
    WorkAssignmentModule,
    AuthModule,
  ],
  controllers: [WorkOrderController],
  providers: [WorkOrderService],
  exports: [WorkOrderService],
})
export class WorkOrderModule {}
