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
exports.ProjectWorkOrdersController = void 0;
const common_1 = require("@nestjs/common");
const work_orders_service_1 = require("../work-orders/work-orders.service");
const projects_service_1 = require("../projects/projects.service");
const create_project_work_order_dto_1 = require("./dto/create-project-work-order.dto");
const update_project_work_order_dto_1 = require("./dto/update-project-work-order.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 2: "/projects/:projectId/work-orders... Put each in its own
// module." JwtAuthGuard only, no PermissionGuard. createdBy always the
// authenticated caller; projectId always the path param; number/type are
// never accepted (see WorkOrderService.createForProject()).
let ProjectWorkOrdersController = class ProjectWorkOrdersController {
    constructor(workOrderService, projectsService) {
        this.workOrderService = workOrderService;
        this.projectsService = projectsService;
    }
    async requireProject(projectId) {
        const project = await this.projectsService.findOne(projectId);
        if (!project)
            throw new common_1.NotFoundException(`Project ${projectId} not found`);
    }
    async findAll(projectId) {
        await this.requireProject(projectId);
        return this.workOrderService.findByProjectId(projectId);
    }
    // claude_prompt.txt ("Backend phase 2 of the ship-repair project
    // system"), Part 2, item 2: "Technicians: reuse WorkOrderService.
    // syncTechnicians. Assign exactly the ids in technicianIds; do NOT
    // auto-add the caller." Unlike WorkOrderController.create() (which
    // merges in assignedTo and the caller themselves), this only ever
    // assigns what the caller explicitly sent -- undefined means "none
    // sent," so nothing is reconciled at all, same as update() below.
    //
    // claude_prompt.txt ("Atomic technician assignment on the new work-order
    // routes"): the work-order write and the technician sync are now one
    // transaction inside createForProject() itself -- this handler no
    // longer calls syncTechnicians() separately, so a bad technician id can
    // no longer leave a work-order row behind with no technicians synced.
    async create(projectId, dto, user) {
        await this.requireProject(projectId);
        const { technicianIds, ...rest } = dto;
        return this.workOrderService.createForProject({ ...rest, projectId, createdBy: user.id }, technicianIds, user.id);
    }
    // "Return 404 unless the work order exists AND belongs to that
    // project" -- a project that doesn't exist can never have a work order
    // pointing at it (operations.work_orders.project_id is ON DELETE
    // RESTRICT, so a referenced project can never be deleted out from
    // under its work orders either), so this one check already covers both
    // cases without a separate project lookup.
    async requireOwnWorkOrder(projectId, id) {
        const workOrder = await this.workOrderService.findOne(id);
        if (!workOrder || workOrder.projectId !== projectId) {
            throw new common_1.NotFoundException(`Work order ${id} not found for project ${projectId}`);
        }
        return workOrder;
    }
    async findOne(projectId, id) {
        return this.requireOwnWorkOrder(projectId, id);
    }
    async update(projectId, id, dto, user) {
        await this.requireOwnWorkOrder(projectId, id);
        const { technicianIds, ...rest } = dto;
        return this.workOrderService.updateForProject(id, rest, technicianIds, user.id);
    }
    async remove(projectId, id) {
        await this.requireOwnWorkOrder(projectId, id);
        await this.workOrderService.remove(id);
    }
};
exports.ProjectWorkOrdersController = ProjectWorkOrdersController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Param)('projectId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ProjectWorkOrdersController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Param)('projectId')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, create_project_work_order_dto_1.CreateProjectWorkOrderDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], ProjectWorkOrdersController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('projectId')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ProjectWorkOrdersController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('projectId')),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, update_project_work_order_dto_1.UpdateProjectWorkOrderDto,
        user_entity_1.User]),
    __metadata("design:returntype", Promise)
], ProjectWorkOrdersController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('projectId')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ProjectWorkOrdersController.prototype, "remove", null);
exports.ProjectWorkOrdersController = ProjectWorkOrdersController = __decorate([
    (0, common_1.Controller)('projects/:projectId/work-orders'),
    __metadata("design:paramtypes", [work_orders_service_1.WorkOrderService,
        projects_service_1.ProjectsService])
], ProjectWorkOrdersController);
