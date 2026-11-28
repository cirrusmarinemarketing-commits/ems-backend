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
exports.VesselProjectsController = void 0;
const common_1 = require("@nestjs/common");
const vessels_service_1 = require("./vessels.service");
const projects_service_1 = require("../projects/projects.service");
const create_vessel_project_dto_1 = require("./dto/create-vessel-project.dto");
const update_vessel_project_dto_1 = require("./dto/update-vessel-project.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2, item 1: "/vessels/:vesselId/projects... Put each in its own
// module (extend the vessels module for item 1...)." JwtAuthGuard only, no
// PermissionGuard -- same as the rest of VesselsModule. createdBy always
// the authenticated caller; vesselId always the path param, never the body.
let VesselProjectsController = class VesselProjectsController {
    constructor(vesselsService, projectsService) {
        this.vesselsService = vesselsService;
        this.projectsService = projectsService;
    }
    async requireVessel(vesselId) {
        const vessel = await this.vesselsService.findOne(vesselId);
        if (!vessel)
            throw new common_1.NotFoundException(`Vessel ${vesselId} not found`);
    }
    async findAll(vesselId) {
        await this.requireVessel(vesselId);
        return this.projectsService.findAllByVesselId(vesselId);
    }
    async create(vesselId, dto, user) {
        await this.requireVessel(vesselId);
        return this.projectsService.create({ ...dto, vesselId, createdBy: user.id });
    }
    // "Return 404 unless the project exists AND belongs to that vessel" --
    // a vessel that doesn't exist can never have a project pointing at it
    // (projects.vessel_id is ON DELETE RESTRICT, so a referenced vessel can
    // never be deleted out from under its projects either), so this one
    // check already covers both cases without a separate vessel lookup.
    async requireOwnProject(vesselId, id) {
        const project = await this.projectsService.findOne(id);
        if (!project || project.vesselId !== vesselId) {
            throw new common_1.NotFoundException(`Project ${id} not found for vessel ${vesselId}`);
        }
        return project;
    }
    async findOne(vesselId, id) {
        return this.requireOwnProject(vesselId, id);
    }
    async update(vesselId, id, dto) {
        await this.requireOwnProject(vesselId, id);
        return this.projectsService.update(id, dto);
    }
    async remove(vesselId, id) {
        await this.requireOwnProject(vesselId, id);
        await this.projectsService.remove(id);
    }
};
exports.VesselProjectsController = VesselProjectsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Param)('vesselId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VesselProjectsController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Param)('vesselId')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, create_vessel_project_dto_1.CreateVesselProjectDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], VesselProjectsController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('vesselId')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VesselProjectsController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('vesselId')),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, update_vessel_project_dto_1.UpdateVesselProjectDto]),
    __metadata("design:returntype", Promise)
], VesselProjectsController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('vesselId')),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], VesselProjectsController.prototype, "remove", null);
exports.VesselProjectsController = VesselProjectsController = __decorate([
    (0, common_1.Controller)('vessels/:vesselId/projects'),
    __metadata("design:paramtypes", [vessels_service_1.VesselsService,
        projects_service_1.ProjectsService])
], VesselProjectsController);
