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
exports.RequisitionsController = void 0;
const common_1 = require("@nestjs/common");
const requisitions_service_1 = require("./requisitions.service");
const create_requisition_dto_1 = require("./dto/create-requisition.dto");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const user_entity_1 = require("../../user-access/entities/user.entity");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten for the Round 1 design. No submit/issue/
// returnLine routes any more (see requisitions.service.ts). create/
// findAll/findOne reuse the pre-existing requisitions.create/.read
// permission codes, untouched by this round -- "Do not touch the
// permission checks that Round 3 already put on the other endpoints."
//
// claude_prompt.txt ("Round 4: Approval routes"): POST :id/approve and
// POST :id/reject are now wired. "Who is allowed to approve is not
// decided... the approval routes are protected only by the app's
// existing authentication (a valid logged-in user), with no permission
// check of any kind" -- JwtAuthGuard only, deliberately no PermissionGuard
// and no @RequirePermission on these two routes specifically.
let RequisitionsController = class RequisitionsController {
    constructor(service) {
        this.service = service;
    }
    create(dto, user) {
        return this.service.createRequisition(dto, user.id);
    }
    findAll() {
        return this.service.findAll();
    }
    findOne(id) {
        return this.service.findOne(id);
    }
    approve(id, user) {
        return this.service.approveRequisition(id, user.id);
    }
    reject(id, user) {
        return this.service.rejectRequisition(id, user.id);
    }
};
exports.RequisitionsController = RequisitionsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('requisitions.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_requisition_dto_1.CreateRequisitionDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], RequisitionsController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('requisitions.read'),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], RequisitionsController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('requisitions.read'),
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], RequisitionsController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(':id/approve'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], RequisitionsController.prototype, "approve", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(':id/reject'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], RequisitionsController.prototype, "reject", null);
exports.RequisitionsController = RequisitionsController = __decorate([
    (0, common_1.Controller)('inventory/requisitions'),
    __metadata("design:paramtypes", [requisitions_service_1.RequisitionsService])
], RequisitionsController);
