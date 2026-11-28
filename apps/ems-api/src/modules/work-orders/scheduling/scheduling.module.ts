import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduledJob } from './entities/scheduled-job.entity';
import { ScheduledJobController } from './scheduling.controller';
import { ScheduledJobService } from './scheduling.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ScheduledJob, User]), AuthModule],
  controllers: [ScheduledJobController],
  providers: [ScheduledJobService],
  exports: [ScheduledJobService],
})
export class ScheduledJobModule {}
