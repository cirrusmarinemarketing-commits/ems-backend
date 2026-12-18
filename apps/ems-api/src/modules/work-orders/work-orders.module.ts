import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkOrder } from './entities/work-order.entity';
import { WorkOrderController } from './work-orders.controller';
import { WorkOrderService } from './work-orders.service';
import { ScheduledJobModule } from './scheduling/scheduling.module';
import { WorkSession } from '../work-sessions/entities/work-session.entity';
import { WorkProgressUpdate } from '../work-progress/entities/work-progress-update.entity';
import { TeamMember } from '../team-members/entities/team-member.entity';
import { WorkAssignmentModule } from '../work-assignments/work-assignments.module';
import { WorkAssignment } from '../work-assignments/entities/work-assignment.entity';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';
import { WorkOrderQuotation } from './entities/work-order-quotation.entity';
import { Quotation } from '../sales/quotations/entities/quotation.entity';
import { ScheduledJob } from './scheduling/entities/scheduled-job.entity';
import { JobClassificationsModule } from '../job-classifications/job-classifications.module';
import { WorkType } from '../work-types/entities/work-type.entity';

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
// [Work Order visibility fix] WorkAssignmentModule/AuthModule are added so
// the controller can resolve "what are they assigned to" (now via the
// authenticated caller's own core.users.id directly -- see
// work-orders.controller.ts; no TeamMemberModule import here any more,
// per this round's backend identity model cleanup, since it was only
// ever needed for a now-removed TeamMemberService lookup). WorkAssignmentModule
// registers WorkOrder only as a bare entity (see work-assignments.module.ts),
// never imports this module back, so this stays a one-directional
// dependency, not a cycle. AuthModule doesn't export TypeOrmModule, so
// User is separately registered here too, exactly as TechnicianReportModule
// already does for the same guard (JwtAuthGuard needs its own User
// repository binding in every consumer module).
//
// [Multi-technician assignment] WorkAssignment/TeamMember are registered
// as bare entities so WorkOrderService itself can read/write
// hr.work_assignments directly, and read hr.team_members for its own
// retained TeamMember View ("attach the assigned technicians' display
// names to every Work Order in this list") -- batched on every read, and
// reconciled against exactly this set of user ids on create/update. Same
// bare-entity pattern already used for WorkSession/WorkProgressUpdate
// above, to avoid a circular module import.
// claude_prompt.txt ("Complete Ship Repair Backend Requirements"):
// WorkOrderQuotation/Quotation/ScheduledJob are added as bare entities
// (same pattern/reasoning as WorkSession/WorkProgressUpdate above -- avoid
// a circular module import) -- WorkOrderService never injects any of them
// via @InjectRepository; it only reaches them through
// `manager.getRepository(...)`/`this.dataSource.getRepository(...)`,
// which works against any entity TypeORM's DataSource already knows about
// regardless of this list. Listed here anyway for the same documentation
// reason this file already keeps TeamMember listed for its own retained
// View feature.
@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkOrder,
      WorkSession,
      WorkProgressUpdate,
      User,
      WorkAssignment,
      TeamMember,
      WorkOrderQuotation,
      Quotation,
      ScheduledJob,
      // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD &
      // Work Order Integration"), Section 5: bare-entity registrations
      // (same pattern/reasoning as WorkSession/WorkProgressUpdate above)
      // so WorkOrderService's legacy-enum-to-Master-Table translation
      // bridge (resolveJobSystemIdFromLegacyJobSystem() /
      // resolveJobSystemIdFromWorkTypeId()) can read operations.work_types
      // directly without importing WorkTypesModule (which would be a new,
      // unnecessary coupling for a bridge that only reads, never writes,
      // that table).
      WorkType,
    ]),
    ScheduledJobModule,
    WorkAssignmentModule,
    AuthModule,
    // claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD &
    // Work Order Integration"), Section 4: imported (not re-implemented)
    // so WorkOrderService can reuse JobSystemsService/JobActionsService's
    // own `assertActiveForWorkOrder()` check -- "validate that referenced
    // Master records exist and are active" lives in exactly one place.
    JobClassificationsModule,
  ],
  controllers: [WorkOrderController],
  providers: [WorkOrderService],
  exports: [WorkOrderService],
})
export class WorkOrderModule {}
