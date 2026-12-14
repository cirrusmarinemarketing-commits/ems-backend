import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkAssignment } from './entities/work-assignment.entity';
import { WorkAssignmentController } from './work-assignments.controller';
import { WorkAssignmentService } from './work-assignments.service';
import { WorkOrder } from '../work-orders/entities/work-order.entity';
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
// [Phase 1 — Authorization Hardening] AuthModule added for the
// JwtAuthGuard/PermissionGuard pair. [Backend identity model cleanup,
// claude_prompt.txt] TeamMemberModule is no longer imported here -- the
// controller's self-service GET exception now compares the query's own
// `userId` directly against the authenticated caller's `user.id`, with no
// TeamMember-specific lookup in between. TypeOrmModule.forFeature([User])
// stays, same pattern as every other guarded module in this task.
@Module({
  imports: [TypeOrmModule.forFeature([WorkAssignment, WorkOrder, User]), AuthModule],
  controllers: [WorkAssignmentController],
  providers: [WorkAssignmentService],
  exports: [WorkAssignmentService],
})
export class WorkAssignmentModule {}
