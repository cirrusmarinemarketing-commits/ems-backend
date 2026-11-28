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
exports.AppAttendanceController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const user_entity_1 = require("../user-access/entities/user.entity");
const app_attendance_service_1 = require("./app-attendance.service");
const submit_attendance_event_dto_1 = require("./dto/submit-attendance-event.dto");
const resolve_pending_checkout_dto_1 = require("./dto/resolve-pending-checkout.dto");
const query_my_scans_dto_1 = require("./dto/query-my-scans.dto");
// claude_prompt.txt (v84 -- App Attendance Backend Implementation):
// a dedicated controller/module, not a new route on the existing
// (elevated, admin-only) DeviceScansController -- same established pattern
// DeviceScansModule itself already uses (DeviceScansController,
// DeviceUserMapController, AttendanceWindowsController: one controller per
// distinct concern, sharing one service). One unified submission endpoint,
// not separate check-in/check-out routes -- hr.device_scans has no
// clock_type/action column at all (confirmed across every round since
// v77), so there is nothing for two routes to mean differently.
let AppAttendanceController = class AppAttendanceController {
    constructor(service) {
        this.service = service;
    }
    async submitEvent(dto, user, res) {
        const { event, replay } = await this.service.submitEvent(user.id, dto);
        // Fresh insertion -> 201 (Nest's own default for @Post()); idempotent
        // replay -> 200, set explicitly here since it differs from that
        // default (approved API contract, v80 §9 / v82 §3).
        res.status(replay ? common_1.HttpStatus.OK : common_1.HttpStatus.CREATED);
        return event;
    }
    async getStatus(user) {
        return this.service.getStatus(user.id);
    }
    // claude_prompt.txt (v140 -- Implement Self-Service My Scans API): same
    // guard/permission as `getStatus` above -- `attendance.read` is already
    // confirmed broadly granted for self-service use (see PROGRESS_LOG.md's
    // v139 investigation), unlike the elevated-only `device_scans.read`
    // DeviceScansController uses, which this endpoint deliberately does not
    // reuse. `user.id` (from the JWT via `@CurrentUser()`) is the only
    // identity ever passed to the service -- `QueryMyScansDto` has no
    // `employeeId`/`userId` field for a caller to supply in the first place.
    async getMyScans(query, user) {
        return this.service.getMyScans(user.id, {
            from: query.from,
            to: query.to,
            page: query.page,
            limit: query.limit,
        });
    }
    // claude_prompt.txt (v111 -- Phase 2 Implementation: Backend Pending
    // Checkout Resolution): a dedicated route (v109/v110 decision #1), not
    // an added field on the existing `events` route, since this flow's
    // timestamp/lock/conflict handling genuinely differs from a normal
    // submission. Same guards/permission as `submitEvent` -- this also
    // inserts a new hr.device_scans row under the authenticated user's own
    // identity, the same create-shaped action `attendance.create` already
    // gates; no new permission string was introduced for it.
    async resolvePendingCheckout(dto, user, res) {
        const { event, replay } = await this.service.resolvePendingCheckout(user.id, dto);
        // Same 201-fresh/200-replay convention as submitEvent.
        res.status(replay ? common_1.HttpStatus.OK : common_1.HttpStatus.CREATED);
        return event;
    }
};
exports.AppAttendanceController = AppAttendanceController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.create'),
    (0, common_1.Post)('events'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [submit_attendance_event_dto_1.SubmitAttendanceEventDto,
        user_entity_1.User, Object]),
    __metadata("design:returntype", Promise)
], AppAttendanceController.prototype, "submitEvent", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)('status'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User]),
    __metadata("design:returntype", Promise)
], AppAttendanceController.prototype, "getStatus", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)('my-scans'),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [query_my_scans_dto_1.QueryMyScansDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], AppAttendanceController.prototype, "getMyScans", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.create'),
    (0, common_1.Post)('pending-checkout/resolve'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [resolve_pending_checkout_dto_1.ResolvePendingCheckoutDto,
        user_entity_1.User, Object]),
    __metadata("design:returntype", Promise)
], AppAttendanceController.prototype, "resolvePendingCheckout", null);
exports.AppAttendanceController = AppAttendanceController = __decorate([
    (0, common_1.Controller)('app-attendance'),
    __metadata("design:paramtypes", [app_attendance_service_1.AppAttendanceService])
], AppAttendanceController);
