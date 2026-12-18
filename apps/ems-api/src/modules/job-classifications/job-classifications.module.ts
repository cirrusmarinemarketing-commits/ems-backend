import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobSystemMaster } from './entities/job-system.entity';
import { JobActionMaster } from './entities/job-action.entity';
import { JobSystemsController } from './job-systems.controller';
import { JobActionsController } from './job-actions.controller';
import { JobSystemsService } from './job-systems.service';
import { JobActionsService } from './job-actions.service';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 2/3. JobSystemsService/JobActionsService
// are exported so WorkOrderModule (Section 4) can import this module and
// reuse them for the "validate referenced Master record exists and is
// active" check, rather than WorkOrderService talking to these
// repositories directly -- same "import the module, reuse its service"
// shape WorkOrderModule already uses for WorkAssignmentModule.
@Module({
  imports: [TypeOrmModule.forFeature([JobSystemMaster, JobActionMaster, User]), AuthModule],
  controllers: [JobSystemsController, JobActionsController],
  providers: [JobSystemsService, JobActionsService],
  exports: [JobSystemsService, JobActionsService],
})
export class JobClassificationsModule {}
