"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkSessionModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const work_session_entity_1 = require("./entities/work-session.entity");
const work_session_segment_entity_1 = require("./entities/work-session-segment.entity");
const work_sessions_controller_1 = require("./work-sessions.controller");
const work_sessions_service_1 = require("./work-sessions.service");
const work_orders_module_1 = require("../work-orders/work-orders.module");
const scheduling_module_1 = require("../work-orders/scheduling/scheduling.module");
const device_scans_module_1 = require("../device-scans/device-scans.module");
const projects_module_1 = require("../projects/projects.module");
const work_assignments_module_1 = require("../work-assignments/work-assignments.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// [§35] WorkOrderModule/ScheduledJobModule imported so WorkSessionService
// can apply the confirmed job status to whichever job the session targets
// -- "update the job status after Job Check-out" (moved to the separate
// confirm-job-status step, see confirmJobStatus()). [Selection lists --
// item 5] ProjectsModule imported so check-in can also reject a completed
// Project target, symmetric with the existing completed-Work-Order check.
// None of these import WorkSessionModule back, so this introduces no
// circular dependency.
// [Technician two-layer check-in flow audit/fix, claude_prompt.txt]
// ClockAttendanceModule REMOVED -- the Background section's target flow
// replaces the old "Employee Attendance clock-in is a prerequisite for Job
// Check-in" gate (ClockAttendanceService.isCurrentlyClockedInToday, which
// read hr.clock_attendance -- the web attendance layer, now disabled) with
// a Layer-1 hr.device_scans check instead (DeviceScansModule, below).
// [Phase 1 -- Attendance Identity Refactoring, claude_prompt.txt]
// TeamMemberModule removed -- the controller now resolves "who is the
// caller" from the authenticated user.id directly. WorkAssignmentModule/
// AuthModule stay (still needed for "what are they assigned to" and
// JwtAuthGuard's own User repository dependency). TypeOrmModule.forFeature
// ([User]) here too, same pattern as every other guarded module in this
// codebase.
let WorkSessionModule = class WorkSessionModule {
};
exports.WorkSessionModule = WorkSessionModule;
exports.WorkSessionModule = WorkSessionModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([work_session_entity_1.WorkSession, work_session_segment_entity_1.WorkSessionSegment, user_entity_1.User]),
            work_orders_module_1.WorkOrderModule,
            scheduling_module_1.ScheduledJobModule,
            device_scans_module_1.DeviceScansModule,
            projects_module_1.ProjectsModule,
            work_assignments_module_1.WorkAssignmentModule,
            auth_module_1.AuthModule,
        ],
        controllers: [work_sessions_controller_1.WorkSessionController],
        providers: [work_sessions_service_1.WorkSessionService],
        exports: [work_sessions_service_1.WorkSessionService],
    })
], WorkSessionModule);
