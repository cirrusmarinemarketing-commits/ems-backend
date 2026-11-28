import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkingSchedule } from './entities/working-schedule.entity';
import { WorkingScheduleController } from './working-schedules.controller';
import { WorkingScheduleService } from './working-schedules.service';
import { AuthModule } from '../auth/auth.module';
import { TeamMemberModule } from '../team-members/team-members.module';
import { User } from '../user-access/entities/user.entity';

// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts. [Attendance-vs-schedule display + working-
// schedules scoping] TeamMemberModule added so the controller can resolve
// "which employee is the authenticated caller" for row-level scoping --
// confirmed no circular risk, same as attendance.module.ts's identical
// addition (TeamMemberModule only imports UserAccessModule/AuthModule).
@Module({
  imports: [TypeOrmModule.forFeature([WorkingSchedule, User]), AuthModule, TeamMemberModule],
  controllers: [WorkingScheduleController],
  providers: [WorkingScheduleService],
  exports: [WorkingScheduleService],
})
export class WorkingScheduleModule {}
