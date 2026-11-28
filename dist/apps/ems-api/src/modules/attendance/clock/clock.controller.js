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
exports.ClockAttendanceController = void 0;
const common_1 = require("@nestjs/common");
const clock_service_1 = require("./clock.service");
const create_clock_event_dto_1 = require("./dto/create-clock-event.dto");
const query_attendance_dto_1 = require("../dto/query-attendance.dto");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../../auth/permissions.service");
const user_entity_1 = require("../../user-access/entities/user.entity");
const UUID_PARAM = ':id';
let ClockAttendanceController = class ClockAttendanceController {
    constructor(service, permissionsService) {
        this.service = service;
        this.permissionsService = permissionsService;
    }
    // [Fix check-in/check-out audit findings] Same `attendance.update`
    // elevated-view signal as AttendanceRecordController -- see that
    // controller's own top comment for the full reasoning (role confirmed
    // live via core.role_permissions).
    async canSeeAllAttendance(userId) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has('attendance.update');
    }
    // [Fix check-in/check-out audit findings] `?employeeId=` used to be
    // trusted as-is with no ownership check -- a non-elevated caller could
    // read any OTHER employee's raw clock-event log just by naming their id
    // in the query string, confirmed as part of the same live leak the audit
    // found on the unscoped no-param case. Now: elevated callers may still
    // optionally filter to one employee (or omit it for everyone, unchanged
    // -- ManagerOverview.tsx's own use); a non-elevated caller is always
    // scoped to their own id, and any `employeeId` they pass is ignored
    // rather than trusted.
    //
    // claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
    // Filtering & Opt-in Pagination): `employeeId` semantics above are
    // entirely unchanged -- only `from`/`to`/`page`/`limit` are new, read
    // off the same shared `QueryAttendanceDto` `AttendanceRecordController`
    // uses. `assertValidAttendanceQuery` runs first, same reasoning as that
    // controller's own `findAll()`.
    async findAll(query, user) {
        (0, query_attendance_dto_1.assertValidAttendanceQuery)(query);
        const options = { from: query.from, to: query.to, page: query.page, limit: query.limit };
        if (await this.canSeeAllAttendance(user.id)) {
            return query.employeeId
                ? this.service.findForEmployee(query.employeeId, options)
                : this.service.findAll(options);
        }
        return this.service.findForEmployee(user.id, options);
    }
    // GET /attendance/clock/status?employeeId=... -- registered before the
    // UUID :id route. Wrapped in an object, not a bare nullable body -- see
    // WorkSessionController.findActive for why a plain `null` return breaks a
    // frontend's `res.json()`.
    //
    // claude_prompt.txt (v129 -- Fix Attendance Clock Status Authorization):
    // `employeeId` used to be trusted as-is with no ownership check -- the
    // exact same leak v128's audit found and fixed on findAll/findOne
    // (above/below), just never applied here too. Same `canSeeAllAttendance`
    // signal, same shape: an elevated caller may name any employeeId; a
    // non-elevated caller may only name their own id, or is rejected with
    // the same ForbiddenException findOne already uses for its own
    // cross-user case -- not a new error type or message convention.
    async status(employeeId, user) {
        if (!employeeId)
            throw new common_1.NotFoundException('employeeId query param is required');
        if (employeeId !== user.id && !(await this.canSeeAllAttendance(user.id))) {
            throw new common_1.ForbiddenException('You can only view your own attendance status');
        }
        const lastEvent = await this.service.findLastEvent(employeeId);
        return { clockedIn: lastEvent?.clockType === 'clock_in', lastEvent };
    }
    async findOne(id, user) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`ClockAttendance ${id} not found`);
        if (await this.canSeeAllAttendance(user.id))
            return record;
        if (record.employeeId !== user.id) {
            throw new common_1.ForbiddenException('You can only view your own attendance records');
        }
        return record;
    }
    async checkIn(dto, user) {
        return this.service.clockIn(user.id, user.id, dto);
    }
    async checkOut(dto, user) {
        return this.service.clockOut(user.id, user.id, dto);
    }
};
exports.ClockAttendanceController = ClockAttendanceController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [query_attendance_dto_1.QueryAttendanceDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], ClockAttendanceController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)('status'),
    __param(0, (0, common_1.Query)('employeeId')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], ClockAttendanceController.prototype, "status", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], ClockAttendanceController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.create'),
    (0, common_1.Post)('check-in'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_clock_event_dto_1.CreateClockEventDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], ClockAttendanceController.prototype, "checkIn", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.create'),
    (0, common_1.Post)('check-out'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_clock_event_dto_1.CreateClockEventDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], ClockAttendanceController.prototype, "checkOut", null);
exports.ClockAttendanceController = ClockAttendanceController = __decorate([
    (0, common_1.Controller)('attendance/clock'),
    __metadata("design:paramtypes", [clock_service_1.ClockAttendanceService,
        permissions_service_1.PermissionsService])
], ClockAttendanceController);
