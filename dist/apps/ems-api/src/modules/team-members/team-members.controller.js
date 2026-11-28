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
exports.TeamMemberController = void 0;
/// <reference types="multer" />
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const team_members_service_1 = require("./team-members.service");
const create_team_member_dto_1 = require("./dto/create-team-member.dto");
const update_team_member_dto_1 = require("./dto/update-team-member.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const user_entity_1 = require("../user-access/entities/user.entity");
const profile_photo_util_1 = require("../../common/profile-photo.util");
const UUID_PARAM = ':id';
let TeamMemberController = class TeamMemberController {
    constructor(service) {
        this.service = service;
    }
    findAll() {
        return this.service.findAll();
    }
    async findOne(id) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`TeamMember ${id} not found`);
        return record;
    }
    create(dto, currentUser) {
        return this.service.create(dto, currentUser.id);
    }
    // [Employee CRUD closure] Deactivate (status: 'inactive' via this same
    // PATCH) is still the normal path for an employee WITH history -- see
    // DELETE below for the no-history case that's actually a hard delete.
    async update(id, dto) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`TeamMember ${id} not found`);
        return this.service.update(id, dto);
    }
    // [Employee CRUD closure] Hard-deletes only an employee with zero
    // history (TeamMemberService.remove's own catalog-driven check) --
    // otherwise a 409 telling the caller to deactivate instead. Unlike
    // PATCH above, no pre-check here: TeamMemberService.remove is the one
    // place that orders "caller deleting their own row" (400) BEFORE
    // "target missing/not an employee" (404), on purpose (a non-employee
    // login deleting its own row should get 400, not 404) -- a controller
    // pre-check would reorder that for exactly this one edge case.
    async remove(id, currentUser) {
        await this.service.remove(id, currentUser.id);
        return { id, deleted: true };
    }
    // [Restore access_scope, make it editable, add profile photo upload,
    // claude_prompt.txt] One file, JPG/PNG/WebP, <=2MB, checked by actual
    // file content (magic numbers via the `file-type` package, confirmed
    // installed -- not just the client-declared mimetype/extension), same
    // ParseFilePipeBuilder pattern storage.controller.ts already uses for
    // its own (differently-limited) evidence-photo upload. Gated on
    // team_members.update, same permission PATCH already requires.
    async uploadPhoto(id, file) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`TeamMember ${id} not found`);
        return this.service.uploadPhoto(id, file);
    }
    async removePhoto(id) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`TeamMember ${id} not found`);
        return this.service.removePhoto(id);
    }
};
exports.TeamMemberController = TeamMemberController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('team_members.read'),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], TeamMemberController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('team_members.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], TeamMemberController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('team_members.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_team_member_dto_1.CreateTeamMemberDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], TeamMemberController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('team_members.update'),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_team_member_dto_1.UpdateTeamMemberDto]),
    __metadata("design:returntype", Promise)
], TeamMemberController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('team_members.delete'),
    (0, common_1.Delete)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], TeamMemberController.prototype, "remove", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('team_members.update'),
    (0, common_1.Post)(`${UUID_PARAM}/photo`),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: profile_photo_util_1.PROFILE_PHOTO_MAX_BYTES } })),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.UploadedFile)(new common_1.ParseFilePipeBuilder()
        .addFileTypeValidator({ fileType: profile_photo_util_1.PROFILE_PHOTO_MIME_PATTERN })
        .addMaxSizeValidator({ maxSize: profile_photo_util_1.PROFILE_PHOTO_MAX_BYTES })
        .build({ errorHttpStatusCode: common_1.HttpStatus.BAD_REQUEST }))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], TeamMemberController.prototype, "uploadPhoto", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('team_members.update'),
    (0, common_1.Delete)(`${UUID_PARAM}/photo`),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], TeamMemberController.prototype, "removePhoto", null);
exports.TeamMemberController = TeamMemberController = __decorate([
    (0, common_1.Controller)('team-members'),
    __metadata("design:paramtypes", [team_members_service_1.TeamMemberService])
], TeamMemberController);
