"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const schedule_1 = require("@nestjs/schedule");
const health_module_1 = require("./health/health.module");
const overview_module_1 = require("./modules/overview/overview.module");
const team_members_module_1 = require("./modules/team-members/team-members.module");
const projects_module_1 = require("./modules/projects/projects.module");
const vessels_module_1 = require("./modules/vessels/vessels.module");
const scheduling_module_1 = require("./modules/work-orders/scheduling/scheduling.module");
const work_orders_module_1 = require("./modules/work-orders/work-orders.module");
const project_work_orders_module_1 = require("./modules/project-work-orders/project-work-orders.module");
const work_types_module_1 = require("./modules/work-types/work-types.module");
const technician_reports_module_1 = require("./modules/technician-reports/technician-reports.module");
// claude_prompt.txt ("Fix the backend boot error"): commented out -- see
// inventory_new.md v2 for why (job-parts depends on inventory submodules
// removed/rewritten for the new design).
// import { JobPartModule } from './modules/job-parts/job-parts.module';
const inventory_module_1 = require("./modules/inventory/inventory.module");
const time_tracking_module_1 = require("./modules/time-tracking/time-tracking.module");
const attendance_module_1 = require("./modules/attendance/attendance.module");
const leave_module_1 = require("./modules/leave/leave.module");
const payroll_module_1 = require("./modules/payroll/payroll.module");
const expense_claims_module_1 = require("./modules/expense-claims/expense-claims.module");
const finance_module_1 = require("./modules/finance/finance.module");
const documents_module_1 = require("./modules/documents/documents.module");
const assets_module_1 = require("./modules/assets/assets.module");
const fleet_module_1 = require("./modules/fleet/fleet.module");
const maintenance_module_1 = require("./modules/maintenance/maintenance.module");
const safety_module_1 = require("./modules/safety/safety.module");
const training_module_1 = require("./modules/training/training.module");
const kpi_module_1 = require("./modules/kpi/kpi.module");
const settings_module_1 = require("./modules/settings/settings.module");
const user_access_module_1 = require("./modules/user-access/user-access.module");
const hr_assistant_module_1 = require("./modules/hr-assistant/hr-assistant.module");
const workflow_automator_module_1 = require("./modules/workflow-automator/workflow-automator.module");
const crm_module_1 = require("./modules/crm/crm.module");
const sales_module_1 = require("./modules/sales/sales.module");
const procurement_module_1 = require("./modules/procurement/procurement.module");
const portal_module_1 = require("./modules/portal/portal.module");
const work_assignments_module_1 = require("./modules/work-assignments/work-assignments.module");
const work_sessions_module_1 = require("./modules/work-sessions/work-sessions.module");
const work_progress_module_1 = require("./modules/work-progress/work-progress.module");
const compensation_module_1 = require("./modules/compensation/compensation.module");
const payroll_components_module_1 = require("./modules/payroll-components/payroll-components.module");
const payroll_line_items_module_1 = require("./modules/payroll-line-items/payroll-line-items.module");
const payroll_periods_module_1 = require("./modules/payroll-periods/payroll-periods.module");
const working_schedules_module_1 = require("./modules/working-schedules/working-schedules.module");
const payroll_policy_module_1 = require("./modules/payroll-policy/payroll-policy.module");
const payroll_calculation_snapshots_module_1 = require("./modules/payroll-calculation-snapshots/payroll-calculation-snapshots.module");
const storage_module_1 = require("./modules/storage/storage.module");
const auth_module_1 = require("./modules/auth/auth.module");
const auto_close_sessions_module_1 = require("./modules/work-sessions/auto-close/auto-close-sessions.module");
const exchange_rate_module_1 = require("./exchange-rate/exchange-rate.module");
const device_scans_module_1 = require("./modules/device-scans/device-scans.module");
const departments_module_1 = require("./modules/departments/departments.module");
const companies_module_1 = require("./modules/companies/companies.module");
const app_attendance_module_1 = require("./modules/app-attendance/app-attendance.module");
// EMS hardening (M3, claude_prompt.txt): these used to silently fall back
// to 'localhost'/'postgres'/''/'cirrus_db' when the env var was missing --
// confirmed in the health audit (finding M3) that a dev/test run which
// forgets to set DB_DATABASE would silently connect to (and could write
// to) the LIVE database instead of failing. Throwing here aborts NestJS
// bootstrap with a clear, named error instead -- never prints the actual
// value, just which variable is missing. `ems-backend/.env` already sets
// all four of these explicitly (confirmed by reading it), so this is not
// expected to change behavior for the user's normal `npm run start`.
function requireDbConfig(config, key) {
    // `=== undefined` (the key is absent entirely), not a falsy check -- an
    // explicitly empty DB_PASSWORD is a legitimate trust-auth local Postgres
    // setup (`.env.example`'s own documented default is `DB_PASSWORD=`) and
    // must stay allowed; only a genuinely unset variable should fail boot.
    const value = config.get(key);
    if (value === undefined) {
        throw new Error(`Missing required environment variable: ${key}. Set it in ems-backend/.env (see ems-backend/.env.example).`);
    }
    return value;
}
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true }),
            // [Attendance/technician-report flow redesign, Part 4] Same
            // @nestjs/schedule + ScheduleModule.forRoot() pattern inventory_sys
            // already uses for its own daily cron job -- this app had neither
            // installed nor registered before this task (confirmed).
            schedule_1.ScheduleModule.forRoot(),
            typeorm_1.TypeOrmModule.forRootAsync({
                imports: [config_1.ConfigModule],
                inject: [config_1.ConfigService],
                useFactory: (config) => ({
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
            health_module_1.HealthModule,
            overview_module_1.OverviewModule,
            team_members_module_1.TeamMemberModule,
            projects_module_1.ProjectsModule,
            vessels_module_1.VesselsModule,
            // claude_prompt.txt ("Fix: GET /work-orders/scheduling is swallowed by
            // GET /work-orders/:id" -- see PROGRESS_LOG.md v39/v40): ScheduledJobModule
            // must be registered here BEFORE WorkOrderModule so ScheduledJobController's
            // routes (prefix 'work-orders/scheduling') bind to the router ahead of
            // WorkOrderController's `:id` route -- otherwise `:id` swallows the
            // literal segment 'scheduling'. WorkOrderModule's own nested import of
            // ScheduledJobModule (work-orders.module.ts, needed for DI) is unchanged;
            // Nest modules are singletons, so this is not a duplicate registration.
            scheduling_module_1.ScheduledJobModule,
            work_orders_module_1.WorkOrderModule,
            project_work_orders_module_1.ProjectWorkOrdersModule,
            work_types_module_1.WorkTypesModule,
            technician_reports_module_1.TechnicianReportModule,
            // JobPartModule,
            inventory_module_1.InventoryModule,
            time_tracking_module_1.TimeEntryModule,
            attendance_module_1.AttendanceRecordModule,
            leave_module_1.LeaveRequestModule,
            payroll_module_1.PayrollRecordModule,
            expense_claims_module_1.ExpenseClaimModule,
            finance_module_1.FinanceModule,
            documents_module_1.DocumentsModule,
            assets_module_1.AssetModule,
            fleet_module_1.VehicleModule,
            maintenance_module_1.MaintenanceScheduleModule,
            safety_module_1.SafetyIncidentModule,
            training_module_1.TrainingRecordModule,
            kpi_module_1.KpiGoalModule,
            settings_module_1.SettingsModule,
            user_access_module_1.UserAccessModule,
            hr_assistant_module_1.HrAssistantModule,
            workflow_automator_module_1.WorkflowAutomatorModule,
            crm_module_1.CrmModule,
            sales_module_1.SalesModule,
            procurement_module_1.ProcurementModule,
            portal_module_1.PortalModule,
            work_assignments_module_1.WorkAssignmentModule,
            work_sessions_module_1.WorkSessionModule,
            auto_close_sessions_module_1.AutoCloseSessionsModule,
            work_progress_module_1.WorkProgressModule,
            compensation_module_1.CompensationModule,
            payroll_components_module_1.PayrollComponentModule,
            payroll_line_items_module_1.PayrollLineItemModule,
            payroll_periods_module_1.PayrollPeriodModule,
            working_schedules_module_1.WorkingScheduleModule,
            payroll_policy_module_1.PayrollPolicyModule,
            payroll_calculation_snapshots_module_1.PayrollCalculationSnapshotModule,
            storage_module_1.StorageModule,
            auth_module_1.AuthModule,
            exchange_rate_module_1.ExchangeRateModule,
            device_scans_module_1.DeviceScansModule,
            departments_module_1.DepartmentsModule,
            app_attendance_module_1.AppAttendanceModule,
            companies_module_1.CompaniesModule
        ],
    })
], AppModule);
