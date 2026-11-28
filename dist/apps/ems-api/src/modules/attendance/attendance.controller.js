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
exports.AttendanceRecordController = void 0;
const common_1 = require("@nestjs/common");
const attendance_service_1 = require("./attendance.service");
const query_attendance_dto_1 = require("./dto/query-attendance.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../auth/permissions.service");
const user_entity_1 = require("../user-access/entities/user.entity");
let AttendanceRecordController = class AttendanceRecordController {
    constructor(service, permissionsService) {
        this.service = service;
        this.permissionsService = permissionsService;
    }
    async canSeeAllAttendance(userId) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has('attendance.update');
    }
    // claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
    // Filtering & Opt-in Pagination): `employeeId` is a genuinely new
    // parameter for this endpoint (it had none before this round) --
    // reuses the exact same ownership pattern `ClockAttendanceController.findAll()`
    // already established: an elevated caller's `employeeId` is honored
    // as-is (or omitted entirely for "all employees", unchanged); a
    // non-elevated caller's `employeeId`, if any, is never read at all --
    // `user.id` is forced instead, the same way it always was. `assertValidAttendanceQuery`
    // runs first, before any permission-codes lookup or query, so a
    // malformed request (e.g. `page` without `limit`) is rejected with 400
    // without the extra DB round trip.
    async findAll(query, user) {
        (0, query_attendance_dto_1.assertValidAttendanceQuery)(query);
        const options = { from: query.from, to: query.to, page: query.page, limit: query.limit };
        if (await this.canSeeAllAttendance(user.id)) {
            return this.service.findAll(query.employeeId, options);
        }
        return this.service.findAll(user.id, options);
    }
    async findOne(id, user) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`AttendanceRecord ${id} not found`);
        if (await this.canSeeAllAttendance(user.id))
            return record;
        if (record.employeeId !== user.id) {
            throw new common_1.ForbiddenException('You can only view your own attendance records');
        }
        return record;
    }
};
exports.AttendanceRecordController = AttendanceRecordController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [query_attendance_dto_1.QueryAttendanceDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], AttendanceRecordController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('attendance.read'),
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], AttendanceRecordController.prototype, "findOne", null);
exports.AttendanceRecordController = AttendanceRecordController = __decorate([
    (0, common_1.Controller)('attendance'),
    __metadata("design:paramtypes", [attendance_service_1.AttendanceRecordService,
        permissions_service_1.PermissionsService])
], AttendanceRecordController);
