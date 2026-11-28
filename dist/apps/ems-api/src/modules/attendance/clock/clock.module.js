"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClockAttendanceModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const clock_attendance_entity_1 = require("./entities/clock-attendance.entity");
const attendance_record_entity_1 = require("../entities/attendance-record.entity");
const clock_controller_1 = require("./clock.controller");
const clock_service_1 = require("./clock.service");
const working_schedules_module_1 = require("../../working-schedules/working-schedules.module");
const work_session_entity_1 = require("../../work-sessions/entities/work-session.entity");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let ClockAttendanceModule = class ClockAttendanceModule {
};
exports.ClockAttendanceModule = ClockAttendanceModule;
exports.ClockAttendanceModule = ClockAttendanceModule = __decorate([
    (0, common_1.Module)({
        // AttendanceRecord is registered directly here (not via
        // AttendanceRecordModule) to avoid a circular import --
        // AttendanceRecordModule already imports this module. See
        // ClockAttendanceService for why this module writes the derived daily
        // summary directly instead of going through AttendanceRecordService
        // (which stays read-only from the API's perspective).
        //
        // [Clock Out vs open Work Session] WorkSession is registered as a bare
        // entity (not by importing WorkSessionModule) so ClockAttendanceService
        // can check "does this employee have an open Job Work Session" --
        // WorkSessionModule already imports ClockAttendanceModule (for the
        // reverse "is the employee clocked in today" check-in precondition), so
        // importing WorkSessionModule back here would be circular. Same
        // avoidance pattern already established in work-orders.module.ts/
        // work-assignments.module.ts.
        // AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
        // own User repository dependency in this module, same pattern as
        // work-orders.module.ts. [Phase 1 -- Attendance Identity Refactoring,
        // claude_prompt.txt] TeamMemberModule removed -- ClockAttendanceController
        // now resolves "who is the caller" from the authenticated user.id
        // directly, no TeamMember lookup needed.
        imports: [typeorm_1.TypeOrmModule.forFeature([clock_attendance_entity_1.ClockAttendance, attendance_record_entity_1.AttendanceRecord, work_session_entity_1.WorkSession, user_entity_1.User]), working_schedules_module_1.WorkingScheduleModule, auth_module_1.AuthModule],
        controllers: [clock_controller_1.ClockAttendanceController],
        providers: [clock_service_1.ClockAttendanceService],
        exports: [clock_service_1.ClockAttendanceService],
    })
], ClockAttendanceModule);
