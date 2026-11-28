import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkAssignment } from './entities/work-assignment.entity';
import { WorkAssignmentController } from './work-assignments.controller';
import { WorkAssignmentService } from './work-assignments.service';
import { WorkOrder } from '../work-orders/entities/work-order.entity';
import { TeamMemberModule } from '../team-members/team-members.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// [My Work filtering fix] WorkOrder is registered as a bare entity (not by
// importing WorkOrderModule) so WorkAssignmentService can filter out
// assignments pointing at a completed Work Order (excludeCompletedWorkOrders)
// without depending on WorkOrderModule -- WorkOrderModule already imports
// WorkAssignmentModule (for the Work Order visibility fix), so importing it
// back here would be circular. Same avoidance pattern already used for
// WorkSession/WorkProgressUpdate in work-orders.module.ts.
//
// [Phase 1 — Authorization Hardening] TeamMemberModule/AuthModule added so
// the controller can resolve "who is the caller" for the self-service GET
// exception and the JwtAuthGuard/PermissionGuard pair -- neither imports
// WorkAssignmentModule back, so this introduces no circularity either.
// TypeOrmModule.forFeature([User]) here too, same pattern as every other
// guarded module in this task.
@Module({
  imports: [TypeOrmModule.forFeature([WorkAssignment, WorkOrder, User]), TeamMemberModule, AuthModule],
  controllers: [WorkAssignmentController],
  providers: [WorkAssignmentService],
  exports: [WorkAssignmentService],
})
export class WorkAssignmentModule {}
