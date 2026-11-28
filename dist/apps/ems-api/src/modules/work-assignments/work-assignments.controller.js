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
exports.WorkAssignmentController = void 0;
const common_1 = require("@nestjs/common");
const work_assignments_service_1 = require("./work-assignments.service");
const create_work_assignment_dto_1 = require("./dto/create-work-assignment.dto");
const update_work_assignment_dto_1 = require("./dto/update-work-assignment.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../auth/permissions.service");
const team_members_service_1 = require("../team-members/team-members.service");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
// [Phase 1 — Authorization Hardening] hr.work_assignments is the table every
// other controller's own visibility scoping reads from (work-orders,
// job-parts, work-sessions) -- it must not be world-writable, and a plain
// technician querying the full/unfiltered roster (or someone else's
// assignments) must not be able to. `work_assignments.read` (new module,
// migration 1788499000000) is held only by Owner/Admin/Manager, mirroring
// exactly how those three roles hold full CRUD on work_orders/inventory
// today. An ordinary technician still needs GET access to their OWN
// assignments though -- MyWorkPage, the dashboard's Current State card, and
// the Job Check-in Work picker (AssignedWorkPicker) all call
// GET /work-assignments?teamMemberId=<self> directly and must keep working;
// that specific case is handled below as a self-service exception, not via
// the permission grant.
let WorkAssignmentController = class WorkAssignmentController {
    constructor(service, teamMemberService, permissionsService) {
        this.service = service;
        this.teamMemberService = teamMemberService;
        this.permissionsService = permissionsService;
    }
    async canManageAssignments(userId) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has('work_assignments.read');
    }
    // No @RequirePermission here -- this route is reachable by ANY
    // authenticated user, but the handler itself enforces "the elevated
    // permission, or exactly your own teamMemberId, never both missing."
    // An unfiltered query, or a query for someone else's teamMemberId,
    // requires work_assignments.read.
    async findAll(user, teamMemberId, projectId, workOrderId, scheduledJobId, taskId, excludeCompletedWorkOrders) {
        if (!(await this.canManageAssignments(user.id))) {
            const me = await this.teamMemberService.findByUserId(user.id);
            if (!me || !teamMemberId || teamMemberId !== me.id) {
                throw new common_1.ForbiddenException('You can only view your own Work Assignments');
            }
        }
        return this.service.findAll({
            teamMemberId,
            projectId,
            workOrderId,
            scheduledJobId,
            taskId,
            excludeCompletedWorkOrders: excludeCompletedWorkOrders === 'true',
        });
    }
    async findOne(id, user) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`WorkAssignment ${id} not found`);
        if (!(await this.canManageAssignments(user.id))) {
            const me = await this.teamMemberService.findByUserId(user.id);
            if (!me || record.teamMemberId !== me.id) {
                throw new common_1.ForbiddenException('You can only view your own Work Assignments');
            }
        }
        return record;
    }
    create(dto) {
        return this.service.create(dto);
    }
    async update(id, dto) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`WorkAssignment ${id} not found`);
        return this.service.update(id, dto);
    }
    async remove(id) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`WorkAssignment ${id} not found`);
        await this.service.remove(id);
    }
};
exports.WorkAssignmentController = WorkAssignmentController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('teamMemberId')),
    __param(2, (0, common_1.Query)('projectId')),
    __param(3, (0, common_1.Query)('workOrderId')),
    __param(4, (0, common_1.Query)('scheduledJobId')),
    __param(5, (0, common_1.Query)('taskId')),
    __param(6, (0, common_1.Query)('excludeCompletedWorkOrders')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User, String, String, String, String, String, String]),
    __metadata("design:returntype", Promise)
], WorkAssignmentController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkAssignmentController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_assignments.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_work_assignment_dto_1.CreateWorkAssignmentDto]),
    __metadata("design:returntype", void 0)
], WorkAssignmentController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_assignments.update'),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_work_assignment_dto_1.UpdateWorkAssignmentDto]),
    __metadata("design:returntype", Promise)
], WorkAssignmentController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_assignments.delete'),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], WorkAssignmentController.prototype, "remove", null);
exports.WorkAssignmentController = WorkAssignmentController = __decorate([
    (0, common_1.Controller)('work-assignments'),
    __metadata("design:paramtypes", [work_assignments_service_1.WorkAssignmentService,
        team_members_service_1.TeamMemberService,
        permissions_service_1.PermissionsService])
], WorkAssignmentController);
