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
exports.WorkProgressController = void 0;
const common_1 = require("@nestjs/common");
const work_progress_service_1 = require("./work-progress.service");
const create_work_progress_update_dto_1 = require("./dto/create-work-progress-update.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const UUID_PARAM = ':id';
let WorkProgressController = class WorkProgressController {
    constructor(service) {
        this.service = service;
    }
    findAll(teamMemberId, projectId, workOrderId, scheduledJobId, taskId) {
        return this.service.findAll({ teamMemberId, projectId, workOrderId, scheduledJobId, taskId });
    }
    async findOne(id) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`WorkProgressUpdate ${id} not found`);
        return record;
    }
    create(dto) {
        return this.service.create(dto);
    }
};
exports.WorkProgressController = WorkProgressController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('teamMemberId')),
    __param(1, (0, common_1.Query)('projectId')),
    __param(2, (0, common_1.Query)('workOrderId')),
    __param(3, (0, common_1.Query)('scheduledJobId')),
    __param(4, (0, common_1.Query)('taskId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, String]),
    __metadata("design:returntype", void 0)
], WorkProgressController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], WorkProgressController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('work_orders.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_work_progress_update_dto_1.CreateWorkProgressUpdateDto]),
    __metadata("design:returntype", void 0)
], WorkProgressController.prototype, "create", null);
exports.WorkProgressController = WorkProgressController = __decorate([
    (0, common_1.Controller)('work-progress-updates'),
    __metadata("design:paramtypes", [work_progress_service_1.WorkProgressService])
], WorkProgressController);
