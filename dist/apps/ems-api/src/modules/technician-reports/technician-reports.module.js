"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TechnicianReportModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const technician_report_entity_1 = require("./entities/technician-report.entity");
const technician_reports_controller_1 = require("./technician-reports.controller");
const technician_reports_service_1 = require("./technician-reports.service");
const team_members_module_1 = require("../team-members/team-members.module");
const work_sessions_module_1 = require("../work-sessions/work-sessions.module");
const working_schedules_module_1 = require("../working-schedules/working-schedules.module");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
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
let TechnicianReportModule = class TechnicianReportModule {
};
exports.TechnicianReportModule = TechnicianReportModule;
exports.TechnicianReportModule = TechnicianReportModule = __decorate([
    (0, common_1.Module)({
        // TypeOrmModule.forFeature([User]) here too -- JwtAuthGuard (from
        // AuthModule) needs @InjectRepository(User) resolvable in whichever
        // module actually instantiates it via @UseGuards(); AuthModule registers
        // that repository for its OWN scope only, and doesn't export
        // TypeOrmModule, so every consumer re-declares it (see
        // UserAccessModule's identical pattern).
        imports: [typeorm_1.TypeOrmModule.forFeature([technician_report_entity_1.TechnicianReport, user_entity_1.User]), team_members_module_1.TeamMemberModule, work_sessions_module_1.WorkSessionModule, working_schedules_module_1.WorkingScheduleModule, auth_module_1.AuthModule],
        controllers: [technician_reports_controller_1.TechnicianReportController],
        providers: [technician_reports_service_1.TechnicianReportService],
        exports: [technician_reports_service_1.TechnicianReportService],
    })
], TechnicianReportModule);
