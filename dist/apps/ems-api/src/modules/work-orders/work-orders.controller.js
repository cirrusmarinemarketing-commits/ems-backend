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
exports.WorkOrderController = void 0;
const common_1 = require("@nestjs/common");
const work_orders_service_1 = require("./work-orders.service");
const create_work_order_dto_1 = require("./dto/create-work-order.dto");
const update_work_order_dto_1 = require("./dto/update-work-order.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const permissions_service_1 = require("../auth/permissions.service");
const team_members_service_1 = require("../team-members/team-members.service");
const work_assignments_service_1 = require("../work-assignments/work-assignments.service");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
// [Work Order visibility fix] Every route here now requires a real
// authenticated caller (JwtAuthGuard) and the matching core.permissions
// grant (PermissionGuard + @RequirePermission), reusing the exact same
// mechanism §38/§40 already built for user-access/technician-reports -- no
// second authorization system. `work_orders.update` is the one signal this
// controller uses to distinguish "sees every Work Order" (Owner/Admin/
// Manager already hold it in the seeded RBAC graph) from "sees only their
// own assigned Work Orders" (Staff holds create+read only): whoever has
// update sees/lists everything; whoever doesn't is scoped to the Work
// Orders named by their own hr.work_assignments rows (the SAME assignment
// relationship /my-work already reads from -- no new assignment model
// introduced), via TeamMemberService.findByUserId() + WorkAssignmentService.
let WorkOrderController = class WorkOrderController {
    constructor(service, teamMemberService, workAssignmentService, permissionsService) {
        this.service = service;
        this.teamMemberService = teamMemberService;
        this.workAssignmentService = workAssignmentService;
        this.permissionsService = permissionsService;
    }
    async canSeeAllWorkOrders(userId) {
        const codes = await this.permissionsService.getPermissionCodesForUser(userId);
        return codes.has('work_orders.update');
    }
    // The set of Work Order ids the caller is personally assigned to, via
    // hr.work_assignments.work_order_id -- not hr.work_assignments rows that
    // point at a Project/Scheduled Job/Task instead (assignedTo a Project
    // doesn't imply visibility into every Work Order under it; the caller
    // must be assigned to the Work Order itself).
    async assignedWorkOrderIds(userId) {
        const me = await this.teamMemberService.findByUserId(userId);
        if (!me)
            return [];
        const assignments = await this.workAssignmentService.findAll({ teamMemberId: me.id });
        return assignments.filter((a) => a.workOrderId).map((a) => a.workOrderId);
    }
    async findAll(user) {
        if (await this.canSeeAllWorkOrders(user.id))
            return this.service.findAll();
        const ids = await this.assignedWorkOrderIds(user.id);
        // No assigned Work Orders -- nothing is "theirs", so they see nothing,
        // never every Work Order by default.
        return this.service.findByIds(ids);
    }
    async findOne(id, user) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`WorkOrder ${id} not found`);
        if (await this.canSeeAllWorkOrders(user.id))
            return record;
        const ids = await this.assignedWorkOrderIds(user.id);
        if (!ids.includes(id)) {
            throw new common_1.ForbiddenException('You can only view Work Orders assigned to you');
        }
        return record;
    }
    async create(dto, user) {
        const created = await this.service.create(dto);
        const teamMemberIds = await this.resolveDesiredTechnicianIds(dto.technicianIds, created.assignedTo, user.id);
        if (teamMemberIds.length === 0)
            return created;
        await this.service.syncTechnicians(created.id, teamMemberIds, user.id);
        return this.service.findOne(created.id);
    }
    // [Multi-technician assignment / Work Order visibility fix -- create]
    // Merges every source of "who should be assigned to this brand-new Work
    // Order" into one set of hr.team_members ids, all reconciled through the
    // exact same hr.work_assignments mechanism findAll()/findOne() already
    // read visibility from -- no second assignment/visibility system:
    //  (a) `technicianIds` from the new multi-select UI (requirement #1),
    //  (b) the legacy single `assignedTo` column, if a caller still sets it
    //      (kept working, though the new forms no longer populate it), and
    //  (c) the caller themselves, UNLESS they already see every Work Order
    //      (Owner/Admin/Manager) -- this is the v59 fix (a Staff creator
    //      must remain able to see their own new Work Order even if they
    //      didn't add themselves as a technician).
    // No RBAC/permission grant changes: a Staff caller could already set
    // `assignedTo` to any team member on create with zero extra permission
    // (CreateWorkOrderDto never restricted it) -- accepting a list instead of
    // one id is the same pre-existing capability, not a new one. Only
    // work_orders.update holders (Owner/Admin/Manager) can reach update()
    // below, so nothing here grants a Staff caller any ability to change an
    // EXISTING Work Order's technicians.
    async resolveDesiredTechnicianIds(technicianIds, assignedTo, callerId) {
        const teamMemberIds = new Set(technicianIds ?? []);
        if (assignedTo)
            teamMemberIds.add(assignedTo);
        if (!(await this.canSeeAllWorkOrders(callerId))) {
            const me = await this.teamMemberService.findByUserId(callerId);
            if (me)
                teamMemberIds.add(me.id);
        }
        return [...teamMemberIds];
    }
    async update(id, dto, user) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`WorkOrder ${id} not found`);
        const updated = await this.service.update(id, dto);
        // [Multi-technician assignment] `technicianIds` is the COMPLETE desired
        // set when present (even `[]`, meaning "unassign everyone") --
        // reconciled against the existing rows by syncTechnicians(), not
        // merged. Omitted entirely (undefined) means this PATCH doesn't touch
        // technicians at all, so every existing caller that doesn't send the
        // field (or any future one) leaves assignments exactly as they were.
        if (dto.technicianIds === undefined)
            return updated;
        await this.service.syncTechnicians(id, dto.technicianIds, user.id);
        return this.service.findOne(id);
    }
    async remove(id) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`WorkOrder ${id} not found`);
        await this.service.remove(id);
    }
};
exports.WorkOrderController = WorkOrderController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)(),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkOrderController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkOrderController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_work_order_dto_1.CreateWorkOrderDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkOrderController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.update'),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_work_order_dto_1.UpdateWorkOrderDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], WorkOrderController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.delete'),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], WorkOrderController.prototype, "remove", null);
exports.WorkOrderController = WorkOrderController = __decorate([
    (0, common_1.Controller)('work-orders'),
    __metadata("design:paramtypes", [work_orders_service_1.WorkOrderService,
        team_members_service_1.TeamMemberService,
        work_assignments_service_1.WorkAssignmentService,
        permissions_service_1.PermissionsService])
], WorkOrderController);
