"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutoCloseSessionsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const auto_close_sessions_task_1 = require("./auto-close-sessions.task");
const auto_close_sessions_controller_1 = require("./auto-close-sessions.controller");
const work_sessions_module_1 = require("../work-sessions.module");
const working_schedules_module_1 = require("../../working-schedules/working-schedules.module");
const technician_reports_module_1 = require("../../technician-reports/technician-reports.module");
const clock_module_1 = require("../../attendance/clock/clock.module");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
// A separate module from WorkSessionModule on purpose: TechnicianReportModule
// already imports WorkSessionModule (to validate/resolve the session a
// report links to), so this task -- which needs BOTH WorkSessionService and
// TechnicianReportService -- importing TechnicianReportModule FROM
// WorkSessionModule would be a real circular module dependency. Sitting
// beside both instead (only app.module.ts registers this one directly)
// avoids the cycle entirely rather than reaching for forwardRef().
//
// TypeOrmModule.forFeature([User]) here too -- JwtAuthGuard (from
// AuthModule) needs @InjectRepository(User) resolvable in whichever module
// actually instantiates it via @UseGuards(); AuthModule doesn't export
// TypeOrmModule, so every consumer re-declares it (same pattern as every
// other guarded module in this app -- confirmed live: omitting this threw
// "Nest can't resolve dependencies of the JwtAuthGuard... UserRepository").
// [Fix check-in/check-out audit findings] ClockAttendanceModule added so
// this task can couple its own stale-Work-Session close to the same
// employee/day's stale Employee Attendance clock-in. No new circular risk:
// ClockAttendanceModule's own imports (WorkingScheduleModule, AuthModule,
// TeamMemberModule) don't reach back into WorkSessionModule/
// TechnicianReportModule/this module.
let AutoCloseSessionsModule = class AutoCloseSessionsModule {
};
exports.AutoCloseSessionsModule = AutoCloseSessionsModule;
exports.AutoCloseSessionsModule = AutoCloseSessionsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_entity_1.User]), work_sessions_module_1.WorkSessionModule, working_schedules_module_1.WorkingScheduleModule, technician_reports_module_1.TechnicianReportModule, clock_module_1.ClockAttendanceModule, auth_module_1.AuthModule],
        controllers: [auto_close_sessions_controller_1.AutoCloseSessionsController],
        providers: [auto_close_sessions_task_1.AutoCloseSessionsTask],
        exports: [auto_close_sessions_task_1.AutoCloseSessionsTask],
    })
], AutoCloseSessionsModule);
