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
exports.VesselsController = void 0;
const common_1 = require("@nestjs/common");
const vessels_service_1 = require("./vessels.service");
const create_vessel_dto_1 = require("./dto/create-vessel.dto");
const update_vessel_dto_1 = require("./dto/update-vessel.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
// claude_prompt.txt ("Phase 1 of a new ship-repair project system"), Task 2:
// "mirror [the projects controller's] exact approach... do not add new
// permission codes or permission migrations. If mirroring requires them,
// stop and tell me instead." It does -- no vessels.* permission codes
// exist in core.permissions (checked live), and the projects controller
// gates every route with PermissionGuard + a resource-scoped code. Stopped
// and asked; you chose authentication only (JwtAuthGuard, no
// PermissionGuard) for every route below, matching the precedent already
// used elsewhere in this codebase for a brand-new module with no existing
// permission concept (e.g. supplier-lookup, stock-adjustments).
let VesselsController = class VesselsController {
    constructor(vesselsService) {
        this.vesselsService = vesselsService;
    }
    findAll() {
        return this.vesselsService.findAll();
    }
    async findOne(id) {
        const vessel = await this.vesselsService.findOne(id);
        if (!vessel)
            throw new common_1.NotFoundException(`Vessel ${id} not found`);
        return vessel;
    }
    // claude_prompt.txt ("Backend phase 2 of the ship-repair project
    // system"), Part 2: createdBy is now always the authenticated caller,
    // never the request body.
    create(dto, user) {
        return this.vesselsService.create(dto, user.id);
    }
    async update(id, dto) {
        const existing = await this.vesselsService.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`Vessel ${id} not found`);
        return this.vesselsService.update(id, dto);
    }
    async remove(id) {
        const existing = await this.vesselsService.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`Vessel ${id} not found`);
        await this.vesselsService.remove(id);
    }
};
exports.VesselsController = VesselsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], VesselsController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VesselsController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_vessel_dto_1.CreateVesselDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], VesselsController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_vessel_dto_1.UpdateVesselDto]),
    __metadata("design:returntype", Promise)
], VesselsController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VesselsController.prototype, "remove", null);
exports.VesselsController = VesselsController = __decorate([
    (0, common_1.Controller)('vessels'),
    __metadata("design:paramtypes", [vessels_service_1.VesselsService])
], VesselsController);
