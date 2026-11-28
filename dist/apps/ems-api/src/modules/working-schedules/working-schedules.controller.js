"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkingScheduleController = void 0;
const common_1 = require("@nestjs/common");
const working_schedules_service_1 = require("./working-schedules.service");
const create_working_schedule_dto_1 = require("./dto/create-working-schedule.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../auth/permissions.service");
const team_members_service_1 = require("../team-members/team-members.service");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
// [Attendance-vs-schedule display + working-schedules scoping] Mirrors
// AttendanceRecordController.canSeeAllAttendance exactly -- same
// `attendance.update` signal (Owner/Admin/Manager, confirmed live in the
// prior audit), same "everyone" vs. "own hr.team_members.id only" shape.
// Closes the leak that same audit found and deliberately left unfixed:
// both GET routes here were gated only by `attendance.read` (held by every
// role) with zero row-level scoping -- any Staff/Accountant/Viewer account
// could already read every employee's full schedule history.
let WorkingScheduleController = class WorkingScheduleController {
    constructor(service, teamMemberService, permissionsService) {
        this.service = service;
        this.teamMemberService = teamMemberService;
        this.permissionsService = permissionsService;
    }
    async canSeeAllSchedules(userId) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has('attendance.update');
    }
    // [Fix, this task] `?employeeId=` used to be trusted as-is with no
    // ownership check, same shape of leak Fix 1 already closed on
    // /attendance/clock. An elevated caller may still optionally filter to
    // one employee (or omit it for everyone); a non-elevated caller is
    // always scoped to their own id, and any `employeeId` they pass is
    // ignored rather than trusted.
    async findAll(employeeId, user) {
        if (await this.canSeeAllSchedules(user.id))
            return this.service.findAll(employeeId);
        const me = await this.teamMemberService.findByUserId(user.id);
        if (!me)
            return [];
        return this.service.findAll(me.id);
    }
    // GET /working-schedules/current?employeeId=...&asOfDate=YYYY-MM-DD --
    // registered before the UUID :id route. Wrapped in an object, not a bare
    // nullable body -- see WorkSessionController.findActive for why a plain
    // `null` return breaks a frontend's `res.json()`.
    // [Fix, this task] employeeId is now optional in the query itself --
    // a non-elevated caller omits it (or names anyone) and always gets their
    // own; an elevated caller must still name one (this route resolves a
    // single employee's current schedule, there is no "everyone's current
    // schedule in one call" shape here -- see Part 3's own batch decision
    // for that).
    async findCurrent(employeeId, asOfDate, user) {
        const canSeeAll = await this.canSeeAllSchedules(user.id);
        let targetEmployeeId;
        if (canSeeAll) {
            if (!employeeId)
                throw new common_1.NotFoundException('employeeId query param is required');
            targetEmployeeId = employeeId;
        }
        else {
            const me = await this.teamMemberService.findByUserId(user.id);
            if (!me)
                throw new common_1.ForbiddenException('No employee profile is linked to this user');
            targetEmployeeId = me.id;
        }
        const current = await this.service.findAsOf(targetEmployeeId, asOfDate);
        return { current };
    }
    async findOne(id) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`WorkingSchedule ${id} not found`);
        return record;
    }
    create(dto) {
        return this.service.create(dto);
    }
};
exports.WorkingScheduleController = WorkingScheduleController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('employeeId')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkingScheduleController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)('current'),
    __param(0, (0, common_1.Query)('employeeId')),
    __param(1, (0, common_1.Query)('asOfDate')),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkingScheduleController.prototype, "findCurrent", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], WorkingScheduleController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_working_schedule_dto_1.CreateWorkingScheduleDto]),
    __metadata("design:returntype", void 0)
], WorkingScheduleController.prototype, "create", null);
exports.WorkingScheduleController = WorkingScheduleController = __decorate([
    (0, common_1.Controller)('working-schedules'),
    __metadata("design:paramtypes", [working_schedules_service_1.WorkingScheduleService,
        team_members_service_1.TeamMemberService,
        permissions_service_1.PermissionsService])
], WorkingScheduleController);
