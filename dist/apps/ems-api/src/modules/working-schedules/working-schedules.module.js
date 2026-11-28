"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkingScheduleModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const working_schedule_entity_1 = require("./entities/working-schedule.entity");
const working_schedules_controller_1 = require("./working-schedules.controller");
const working_schedules_service_1 = require("./working-schedules.service");
const auth_module_1 = require("../auth/auth.module");
const team_members_module_1 = require("../team-members/team-members.module");
const user_entity_1 = require("../user-access/entities/user.entity");
// AuthModule/User added so JwtAuthGuard/PermissionGuard can resolve their
// own User repository dependency in this module, same pattern as
// work-orders.module.ts. [Attendance-vs-schedule display + working-
// schedules scoping] TeamMemberModule added so the controller can resolve
// "which employee is the authenticated caller" for row-level scoping --
// confirmed no circular risk, same as attendance.module.ts's identical
// addition (TeamMemberModule only imports UserAccessModule/AuthModule).
let WorkingScheduleModule = class WorkingScheduleModule {
};
exports.WorkingScheduleModule = WorkingScheduleModule;
exports.WorkingScheduleModule = WorkingScheduleModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([working_schedule_entity_1.WorkingSchedule, user_entity_1.User]), auth_module_1.AuthModule, team_members_module_1.TeamMemberModule],
        controllers: [working_schedules_controller_1.WorkingScheduleController],
        providers: [working_schedules_service_1.WorkingScheduleService],
        exports: [working_schedules_service_1.WorkingScheduleService],
    })
], WorkingScheduleModule);
