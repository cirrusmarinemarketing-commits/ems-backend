import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TechnicianReport } from './entities/technician-report.entity';
import { TechnicianReportController } from './technician-reports.controller';
import { TechnicianReportService } from './technician-reports.service';
import { TeamMemberModule } from '../team-members/team-members.module';
import { WorkSessionModule } from '../work-sessions/work-sessions.module';
import { WorkingScheduleModule } from '../working-schedules/working-schedules.module';
import { AuthModule } from '../auth/auth.module';
import { User } from '../user-access/entities/user.entity';

// [Inventory addendum] technician-reports/parts (technician_report_parts)
// removed -- superseded by the top-level JobPartModule (operations.job_parts),
// wired into AppModule directly (see work-orders.module.ts for the same note).
//
// [Technician Report automatic fields, v16] TeamMemberModule imported so
// the service can resolve technicianName from technicianId (never trusted
// as client-supplied free text). [Fix Hours/OT display + real work
// schedule] WorkingScheduleModule reintroduced -- B4 had removed it in
// favor of a flat REGULAR_HOURS_PER_DAY threshold; overtime is now computed
// against the technician's real hr.working_schedules row again.
// [v17] WorkSessionModule imported so report creation can validate/resolve
// the completed Work Session it links to (never to create a new one --
// that would be a second check-in system). AuthModule imported for
// JwtAuthGuard/PermissionGuard, same pattern as UserAccessModule (§38).
@Module({
  // TypeOrmModule.forFeature([User]) here too -- JwtAuthGuard (from
  // AuthModule) needs @InjectRepository(User) resolvable in whichever
  // module actually instantiates it via @UseGuards(); AuthModule registers
  // that repository for its OWN scope only, and doesn't export
  // TypeOrmModule, so every consumer re-declares it (see
  // UserAccessModule's identical pattern).
  imports: [TypeOrmModule.forFeature([TechnicianReport, User]), TeamMemberModule, WorkSessionModule, WorkingScheduleModule, AuthModule],
  controllers: [TechnicianReportController],
  providers: [TechnicianReportService],
  exports: [TechnicianReportService],
})
export class TechnicianReportModule {}
