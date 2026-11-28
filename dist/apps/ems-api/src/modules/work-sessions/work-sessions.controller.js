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
exports.WorkSessionController = void 0;
const common_1 = require("@nestjs/common");
const work_sessions_service_1 = require("./work-sessions.service");
const check_in_dto_1 = require("./dto/check-in.dto");
const check_out_dto_1 = require("./dto/check-out.dto");
const confirm_job_status_dto_1 = require("./dto/confirm-job-status.dto");
const update_work_session_dto_1 = require("./dto/update-work-session.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../auth/permissions.service");
const work_assignments_service_1 = require("../work-assignments/work-assignments.service");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
// [Phase 1 — Authorization Hardening] Work Sessions has no permission module
// of its own (confirmed -- no work_sessions.* rows exist). Reuses
// `work_orders.*` instead: sessions are Work-Order-operational data (the
// same "shared workspace" category as Job Parts/Stock Activity), and every
// session's GPS/selfie evidence is sensitive enough to warrant the same
// scoping discipline as work-orders.controller.ts, not a looser one.
// `work_orders.read` gates viewing; `work_orders.update` (Owner/Admin/
// Manager) is the "sees every session, not just assigned/own ones" override,
// same convention as everywhere else. Check-in/check-out/start/cancel are
// deliberately NOT gated on a permission at all (JwtAuthGuard only) -- these
// are self-service actions (a technician recording their OWN work), enforced
// instead by verifying the session's teamMemberId matches the caller's own
// linked hr.team_members row (or the caller holds the override).
let WorkSessionController = class WorkSessionController {
    constructor(service, workAssignmentService, permissionsService) {
        this.service = service;
        this.workAssignmentService = workAssignmentService;
        this.permissionsService = permissionsService;
    }
    async canSeeAllSessions(userId) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has('work_orders.update');
    }
    async assignedWorkOrderIds(userId) {
        const assignments = await this.workAssignmentService.findAll({ teamMemberId: userId });
        return assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId);
    }
    async findAll(user, teamMemberId, status, projectId, workOrderId, scheduledJobId, taskId) {
        if (await this.canSeeAllSessions(user.id)) {
            return this.service.findAll({ teamMemberId, status, projectId, workOrderId, scheduledJobId, taskId });
        }
        // Shared Work Order data: every technician assigned to a Work Order
        // may see every session logged against it, not only their own --
        // exactly the "same operational context" principle this redesign is
        // built around, not a regression from it.
        if (workOrderId) {
            const ids = await this.assignedWorkOrderIds(user.id);
            if (!ids.includes(workOrderId)) {
                throw new common_1.ForbiddenException('You can only view Work Sessions for Work Orders assigned to you');
            }
            return this.service.findAll({ teamMemberId, status, workOrderId, scheduledJobId, taskId });
        }
        if (teamMemberId && teamMemberId === user.id) {
            return this.service.findAll({ teamMemberId, status, projectId, scheduledJobId, taskId });
        }
        // No usable scope (no workOrderId, and no teamMemberId matching the
        // caller themselves) -- default to the caller's own sessions only,
        // never every session company-wide.
        return this.service.findAll({ teamMemberId: user.id, status });
    }
    // GET /work-sessions/active?teamMemberId=... -- the "am I currently
    // checked in, and where" query the frontend's Active Work Session widget
    // polls. Must be registered before the UUID :id route. Wrapped in an
    // object (not a bare nullable body) because Nest/Express sends a
    // zero-length body -- not the literal text "null" -- for a controller
    // returning null, which breaks a frontend's `res.json()`.
    async findActive(user, teamMemberId) {
        if (!teamMemberId)
            throw new common_1.NotFoundException('teamMemberId query param is required');
        if (!(await this.canSeeAllSessions(user.id)) && teamMemberId !== user.id) {
            throw new common_1.ForbiddenException('You can only check your own active Work Session');
        }
        const activeSession = await this.service.findActive(teamMemberId);
        return { activeSession };
    }
    // [Attendance/technician-report flow redesign, Part 3] GET /work-sessions/
    // pending-reports?teamMemberId=... -- "for the CURRENT technician" by
    // default (defaults to the caller's own linked team member, same as
    // findActive above); an elevated caller (canSeeAllSessions) may pass a
    // different teamMemberId to check on someone else's, same override
    // pattern as every other route here. Registered ahead of the UUID :id
    // route, same reasoning as 'active' above.
    async findPendingReports(user, teamMemberId) {
        let targetTeamMemberId = teamMemberId;
        if (!(await this.canSeeAllSessions(user.id))) {
            if (teamMemberId && teamMemberId !== user.id) {
                throw new common_1.ForbiddenException('You can only view your own pending reports');
            }
            targetTeamMemberId = user.id;
        }
        else if (!targetTeamMemberId) {
            targetTeamMemberId = user.id;
        }
        return this.service.findPendingReports(targetTeamMemberId);
    }
    async findOne(id, user) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`WorkSession ${id} not found`);
        if (!(await this.canSeeAllSessions(user.id))) {
            const isOwn = record.teamMemberId === user.id;
            const isAssignedWorkOrder = !!record.workOrderId && (await this.assignedWorkOrderIds(user.id)).includes(record.workOrderId);
            if (!isOwn && !isAssignedWorkOrder) {
                throw new common_1.ForbiddenException('You can only view your own Work Sessions or ones for a Work Order assigned to you');
            }
        }
        return record;
    }
    // Self-service: authentication only, no @RequirePermission -- a
    // technician checks themselves in. dto.teamMemberId must resolve to the
    // caller's own linked team member, unless the caller holds the
    // work_orders.update override (an Admin/Manager correcting a record on
    // someone's behalf).
    async checkIn(dto, user) {
        if (!(await this.canSeeAllSessions(user.id)) && dto.teamMemberId !== user.id) {
            throw new common_1.ForbiddenException('You can only check yourself in');
        }
        // [Backend is_technician enforcement] Work Order check-in specifically
        // -- the one target type v92's auto-assignment applies to, and the
        // one case v93's audit named. Project/Scheduled Job/Task check-in stay
        // open to any authenticated Staff account: no earlier round ever
        // scoped those to technicians, and Part 3's office-employee reporting
        // flow (filed directly against a Project/Task assignment, no session
        // at all) doesn't even use this endpoint -- but if a future round adds
        // a real Project-check-in flow for office work, this is deliberately
        // narrow enough not to block it.
        if (dto.workOrderId) {
            await this.permissionsService.assertIsTechnician(user.id, 'check in to a Work Order');
        }
        return this.service.checkIn(dto);
    }
    async assertOwnSessionOrOverride(id, user) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`WorkSession ${id} not found`);
        if (await this.canSeeAllSessions(user.id))
            return;
        if (record.teamMemberId !== user.id) {
            throw new common_1.ForbiddenException('You can only act on your own Work Session');
        }
    }
    async checkOut(id, dto, user) {
        await this.assertOwnSessionOrOverride(id, user);
        return this.service.checkOut(id, dto);
    }
    // [§35] "Record when the technician starts the job. Allow recording
    // immediately or later." -- the "later" path; "immediately" is
    // CheckInDto.startNow instead.
    async startJob(id, user) {
        await this.assertOwnSessionOrOverride(id, user);
        return this.service.startJob(id);
    }
    // [Technician two-layer check-in flow audit/fix] Self-service, same
    // ownership rule as check-out/start/cancel above -- no request body
    // (times come from the server clock, §7).
    async startBreak(id, user) {
        await this.assertOwnSessionOrOverride(id, user);
        return this.service.startBreak(id, user.id);
    }
    async resume(id, user) {
        await this.assertOwnSessionOrOverride(id, user);
        return this.service.resumeFromBreak(id, user.id);
    }
    // [Technician two-layer check-in flow audit/fix] Separate step after
    // check-out -- see ConfirmJobStatusDto / WorkSessionService.confirmJobStatus.
    async confirmJobStatus(id, dto, user) {
        await this.assertOwnSessionOrOverride(id, user);
        return this.service.confirmJobStatus(id, dto);
    }
    async cancel(id, user) {
        await this.assertOwnSessionOrOverride(id, user);
        return this.service.cancel(id);
    }
    // Elevated only -- an administrative correction to a historical record,
    // not a self-service action.
    update(id, dto) {
        return this.service.update(id, dto);
    }
    async remove(id) {
        await this.service.remove(id);
    }
};
exports.WorkSessionController = WorkSessionController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)(),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('teamMemberId')),
    __param(2, (0, common_1.Query)('status')),
    __param(3, (0, common_1.Query)('projectId')),
    __param(4, (0, common_1.Query)('workOrderId')),
    __param(5, (0, common_1.Query)('scheduledJobId')),
    __param(6, (0, common_1.Query)('taskId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)('active'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('teamMemberId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, String]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "findActive", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)('pending-reports'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('teamMemberId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, String]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "findPendingReports", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)('check-in'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [check_in_dto_1.CheckInDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "checkIn", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(`${UUID_PARAM}/check-out`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, check_out_dto_1.CheckOutDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "checkOut", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(`${UUID_PARAM}/start`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "startJob", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(`${UUID_PARAM}/break`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "startBreak", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(`${UUID_PARAM}/resume`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "resume", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(`${UUID_PARAM}/confirm-job-status`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, confirm_job_status_dto_1.ConfirmJobStatusDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "confirmJobStatus", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(`${UUID_PARAM}/cancel`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "cancel", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.update'),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_work_session_dto_1.UpdateWorkSessionDto]),
    __metadata("design:returntype", void 0)
], WorkSessionController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.update'),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], WorkSessionController.prototype, "remove", null);
exports.WorkSessionController = WorkSessionController = __decorate([
    (0, common_1.Controller)('work-sessions'),
    __metadata("design:paramtypes", [work_sessions_service_1.WorkSessionService,
        work_assignments_service_1.WorkAssignmentService,
        permissions_service_1.PermissionsService])
], WorkSessionController);
