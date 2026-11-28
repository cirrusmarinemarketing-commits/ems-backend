"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollPeriodModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const payroll_period_entity_1 = require("./entities/payroll-period.entity");
const payroll_record_entity_1 = require("../payroll/entities/payroll-record.entity");
const payroll_line_item_entity_1 = require("../payroll-line-items/entities/payroll-line-item.entity");
const payroll_calculation_snapshot_entity_1 = require("../payroll-calculation-snapshots/entities/payroll-calculation-snapshot.entity");
const attendance_record_entity_1 = require("../attendance/entities/attendance-record.entity");
const payroll_periods_controller_1 = require("./payroll-periods.controller");
const payroll_periods_service_1 = require("./payroll-periods.service");
const team_members_module_1 = require("../team-members/team-members.module");
const compensation_module_1 = require("../compensation/compensation.module");
const payroll_components_module_1 = require("../payroll-components/payroll-components.module");
const working_schedules_module_1 = require("../working-schedules/working-schedules.module");
const payroll_policy_module_1 = require("../payroll-policy/payroll-policy.module");
const leave_module_1 = require("../leave/leave.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
let PayrollPeriodModule = class PayrollPeriodModule {
};
exports.PayrollPeriodModule = PayrollPeriodModule;
exports.PayrollPeriodModule = PayrollPeriodModule = __decorate([
    (0, common_1.Module)({
        // PayrollRecord/PayrollLineItem/PayrollCalculationSnapshot/AttendanceRecord
        // are registered directly (not via their own feature modules) so the
        // calculate/review/approve/pay cascades can run inside a single
        // DataSource transaction spanning all of them -- see PayrollPeriodService.
        // AttendanceRecord (§33) replaces WorkSession as the actual/overtime-hours
        // source -- see PayrollPeriodService.calculate()'s comment for why.
        // AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
        // own User repository dependency in this module, same pattern as
        // work-orders.module.ts.
        imports: [
            typeorm_1.TypeOrmModule.forFeature([payroll_period_entity_1.PayrollPeriod, payroll_record_entity_1.PayrollRecord, payroll_line_item_entity_1.PayrollLineItem, payroll_calculation_snapshot_entity_1.PayrollCalculationSnapshot, attendance_record_entity_1.AttendanceRecord, user_entity_1.User]),
            team_members_module_1.TeamMemberModule,
            compensation_module_1.CompensationModule,
            payroll_components_module_1.PayrollComponentModule,
            working_schedules_module_1.WorkingScheduleModule,
            payroll_policy_module_1.PayrollPolicyModule,
            leave_module_1.LeaveRequestModule,
            auth_module_1.AuthModule,
        ],
        controllers: [payroll_periods_controller_1.PayrollPeriodController],
        providers: [payroll_periods_service_1.PayrollPeriodService],
        exports: [payroll_periods_service_1.PayrollPeriodService],
    })
], PayrollPeriodModule);
