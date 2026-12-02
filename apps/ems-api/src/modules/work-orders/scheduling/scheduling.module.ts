import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduledJob } from './entities/scheduled-job.entity';
import { ScheduledJobController } from './scheduling.controller';
import { ScheduledJobService } from './scheduling.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { WorkAssignmentModule } from '../../work-assignments/work-assignments.module';

@Module({
  imports: [TypeOrmModule.forFeature([ScheduledJob, User]), AuthModule, WorkAssignmentModule],
  controllers: [ScheduledJobController],
  providers: [ScheduledJobService],
  exports: [ScheduledJobService],
})
export class ScheduledJobModule {}
