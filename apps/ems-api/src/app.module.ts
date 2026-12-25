import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HealthModule } from './health/health.module';
import { OverviewModule } from './modules/overview/overview.module';
import { TeamMemberModule } from './modules/team-members/team-members.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { VesselsModule } from './modules/vessels/vessels.module';
import { ScheduledJobModule } from './modules/work-orders/scheduling/scheduling.module';
import { WorkOrderModule } from './modules/work-orders/work-orders.module';
import { ProjectWorkOrdersModule } from './modules/project-work-orders/project-work-orders.module';
import { JobClassificationsModule } from './modules/job-classifications/job-classifications.module';
import { TechnicianReportModule } from './modules/technician-reports/technician-reports.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { TimeEntryModule } from './modules/time-tracking/time-tracking.module';
import { AttendanceRecordModule } from './modules/attendance/attendance.module';
import { LeaveRequestModule } from './modules/leave/leave.module';
import { PayrollRecordModule } from './modules/payroll/payroll.module';
import { ExpenseClaimModule } from './modules/expense-claims/expense-claims.module';
import { FinanceModule } from './modules/finance/finance.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { AssetModule } from './modules/assets/assets.module';
import { VehicleModule } from './modules/fleet/fleet.module';
import { MaintenanceScheduleModule } from './modules/maintenance/maintenance.module';
import { SafetyIncidentModule } from './modules/safety/safety.module';
import { TrainingRecordModule } from './modules/training/training.module';
import { KpiGoalModule } from './modules/kpi/kpi.module';
import { SettingsModule } from './modules/settings/settings.module';
import { UserAccessModule } from './modules/user-access/user-access.module';
import { HrAssistantModule } from './modules/hr-assistant/hr-assistant.module';
import { WorkflowAutomatorModule } from './modules/workflow-automator/workflow-automator.module';
import { CrmModule } from './modules/crm/crm.module';
import { SalesModule } from './modules/sales/sales.module';
import { CostControlModule } from './modules/cost-control/cost-control.module';
import { DbBackupModule } from './modules/db-backup/db-backup.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { PortalModule } from './modules/portal/portal.module';
import { WorkAssignmentModule } from './modules/work-assignments/work-assignments.module';
import { WorkSessionModule } from './modules/work-sessions/work-sessions.module';
import { WorkProgressModule } from './modules/work-progress/work-progress.module';
import { CompensationModule } from './modules/compensation/compensation.module';
import { PayrollComponentModule } from './modules/payroll-components/payroll-components.module';
import { PayrollLineItemModule } from './modules/payroll-line-items/payroll-line-items.module';
import { PayrollPeriodModule } from './modules/payroll-periods/payroll-periods.module';
import { WorkingScheduleModule } from './modules/working-schedules/working-schedules.module';
import { PayrollPolicyModule } from './modules/payroll-policy/payroll-policy.module';
import { PayrollCalculationSnapshotModule } from './modules/payroll-calculation-snapshots/payroll-calculation-snapshots.module';
import { StorageModule } from './modules/storage/storage.module';
import { AuthModule } from './modules/auth/auth.module';
import { AutoCloseSessionsModule } from './modules/work-sessions/auto-close/auto-close-sessions.module';
import { ExchangeRateModule } from './exchange-rate/exchange-rate.module';
import { DeviceScansModule } from './modules/device-scans/device-scans.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { AppAttendanceModule } from './modules/app-attendance/app-attendance.module';

// EMS hardening (M3, claude_prompt.txt): these used to silently fall back
// to 'localhost'/'postgres'/''/'cirrus_db' when the env var was missing --
// confirmed in the health audit (finding M3) that a dev/test run which
// forgets to set DB_DATABASE would silently connect to (and could write
// to) the LIVE database instead of failing. Throwing here aborts NestJS
// bootstrap with a clear, named error instead -- never prints the actual
// value, just which variable is missing. `ems-backend/.env` already sets
// all four of these explicitly (confirmed by reading it), so this is not
// expected to change behavior for the user's normal `npm run start`.
function requireDbConfig(config: ConfigService, key: string): string {
  // `=== undefined` (the key is absent entirely), not a falsy check -- an
  // explicitly empty DB_PASSWORD is a legitimate trust-auth local Postgres
  // setup (`.env.example`'s own documented default is `DB_PASSWORD=`) and
  // must stay allowed; only a genuinely unset variable should fail boot.
  const value = config.get<string>(key);
  if (value === undefined) {
    throw new Error(
      `Missing required environment variable: ${key}. Set it in ems-backend/.env (see ems-backend/.env.example).`,
    );
  }
  return value;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // [Attendance/technician-report flow redesign, Part 4] Same
    // @nestjs/schedule + ScheduleModule.forRoot() pattern inventory_sys
    // already uses for its own daily cron job -- this app had neither
    // installed nor registered before this task (confirmed).
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: requireDbConfig(config, 'DB_HOST'),
        port: parseInt(config.get('DB_PORT', '5432'), 10),
        username: requireDbConfig(config, 'DB_USERNAME'),
        password: requireDbConfig(config, 'DB_PASSWORD'),
        database: requireDbConfig(config, 'DB_DATABASE'),
        autoLoadEntities: true,
        // database/schema.sql is the source of truth for DDL - TypeORM must
        // never auto-generate or alter tables.
        synchronize: false,
        logging: ['error', 'warn'],
      }),
    }),
    HealthModule,
    OverviewModule,
    TeamMemberModule,
    ProjectsModule,
    VesselsModule,
    // claude_prompt.txt ("Fix: GET /work-orders/scheduling is swallowed by
    // GET /work-orders/:id" -- see PROGRESS_LOG.md v39/v40): ScheduledJobModule
    // must be registered here BEFORE WorkOrderModule so ScheduledJobController's
    // routes (prefix 'work-orders/scheduling') bind to the router ahead of
    // WorkOrderController's `:id` route -- otherwise `:id` swallows the
    // literal segment 'scheduling'. WorkOrderModule's own nested import of
    // ScheduledJobModule (work-orders.module.ts, needed for DI) is unchanged;
    // Nest modules are singletons, so this is not a duplicate registration.
    ScheduledJobModule,
    WorkOrderModule,
    ProjectWorkOrdersModule,
    // claude_prompt.txt ("Complete Work Order Job Classification Migration
    // -- Backend & Frontend"), section 2.1: WorkTypesModule removed
    // entirely -- the obsolete /work-types routes it served operated on
    // operations.work_types, which the already-executed migration
    // 1796208000000-RetireLegacyWorkOrderClassification drops as a whole
    // table. JobClassificationsModule (job-systems/job-actions) is the
    // current, supported classification model.
    JobClassificationsModule,
    TechnicianReportModule,
    InventoryModule,
    TimeEntryModule,
    AttendanceRecordModule,
    LeaveRequestModule,
    PayrollRecordModule,
    ExpenseClaimModule,
    FinanceModule,
    DocumentsModule,
    AssetModule,
    VehicleModule,
    MaintenanceScheduleModule,
    SafetyIncidentModule,
    TrainingRecordModule,
    KpiGoalModule,
    SettingsModule,
    UserAccessModule,
    HrAssistantModule,
    WorkflowAutomatorModule,
    CrmModule,
    SalesModule,
    CostControlModule,
    DbBackupModule,
    ProcurementModule,
    PortalModule,
    WorkAssignmentModule,
    WorkSessionModule,
    AutoCloseSessionsModule,
    WorkProgressModule,
    CompensationModule,
    PayrollComponentModule,
    PayrollLineItemModule,
    PayrollPeriodModule,
    WorkingScheduleModule,
    PayrollPolicyModule,
    PayrollCalculationSnapshotModule,
    StorageModule,
    AuthModule,
    ExchangeRateModule,
    DeviceScansModule,
    DepartmentsModule,
    AppAttendanceModule,
    CompaniesModule
  ],
})
export class AppModule { }
