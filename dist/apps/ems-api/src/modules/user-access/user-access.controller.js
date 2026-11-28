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
exports.UserAccessController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const user_access_service_1 = require("./user-access.service");
const create_user_dto_1 = require("./dto/create-user.dto");
const update_user_dto_1 = require("./dto/update-user.dto");
const replace_user_roles_dto_1 = require("./dto/replace-user-roles.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const user_entity_1 = require("./entities/user.entity");
const profile_photo_util_1 = require("../../common/profile-photo.util");
const UUID_PARAM = ':id';
let UserAccessController = class UserAccessController {
    constructor(userAccessService) {
        this.userAccessService = userAccessService;
    }
    // --------------------------------------------------
    // USER QUERIES
    // --------------------------------------------------
    findAllUsers() {
        return this.userAccessService.findAllUsers();
    }
    findUserDetails(id) {
        return this.userAccessService.findUserDetails(id);
    }
    // --------------------------------------------------
    // USER ROLE QUERIES
    // --------------------------------------------------
    findAllUserRoleAssignments() {
        return this.userAccessService.findAllUserRoleAssignments();
    }
    findRoleIdsForUser(id) {
        return this.userAccessService.findRoleIdsForUser(id);
    }
    // --------------------------------------------------
    // CREATE USER
    // --------------------------------------------------
    createUser(dto, currentUser) {
        return this.userAccessService.createUser(dto, currentUser.id);
    }
    // --------------------------------------------------
    // UPDATE USER
    // --------------------------------------------------
    async updateUser(id, dto) {
        const existing = await this.userAccessService.findOne(id);
        if (!existing) {
            throw new common_1.NotFoundException(`User ${id} not found`);
        }
        return this.userAccessService.updateUser(id, dto);
    }
    // --------------------------------------------------
    // REPLACE USER ROLES
    // --------------------------------------------------
    async replaceUserRoles(id, dto, user) {
        await this.userAccessService.replaceUserRoles(id, dto.roleIds, user.id);
    }
    // --------------------------------------------------
    // PROFILE PHOTO
    // --------------------------------------------------
    async uploadPhoto(id, file) {
        const existing = await this.userAccessService.findOne(id);
        if (!existing) {
            throw new common_1.NotFoundException(`User ${id} not found`);
        }
        return this.userAccessService.uploadPhoto(id, file);
    }
    async removePhoto(id) {
        const existing = await this.userAccessService.findOne(id);
        if (!existing) {
            throw new common_1.NotFoundException(`User ${id} not found`);
        }
        return this.userAccessService.removePhoto(id);
    }
    // --------------------------------------------------
    // DELETE USER
    // --------------------------------------------------
    async removeUser(id, currentUser) {
        await this.userAccessService.removeUser(id, currentUser.id);
        return {
            id,
            deleted: true,
        };
    }
};
exports.UserAccessController = UserAccessController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.read'),
    (0, common_1.Get)('users'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], UserAccessController.prototype, "findAllUsers", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.read'),
    (0, common_1.Get)(`users/${UUID_PARAM}/details`),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], UserAccessController.prototype, "findUserDetails", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.read'),
    (0, common_1.Get)('users/roles'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], UserAccessController.prototype, "findAllUserRoleAssignments", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.read'),
    (0, common_1.Get)(`users/${UUID_PARAM}/roles`),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], UserAccessController.prototype, "findRoleIdsForUser", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.create'),
    (0, common_1.Post)('users'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_user_dto_1.CreateUserDto,
        user_entity_1.User]),
    __metadata("design:returntype", void 0)
], UserAccessController.prototype, "createUser", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.update'),
    (0, common_1.Patch)(`users/${UUID_PARAM}`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_user_dto_1.UpdateUserDto]),
    __metadata("design:returntype", Promise)
], UserAccessController.prototype, "updateUser", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.update'),
    (0, common_1.Put)(`users/${UUID_PARAM}/roles`),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, replace_user_roles_dto_1.ReplaceUserRolesDto,
        user_entity_1.User]),
    __metadata("design:returntype", Promise)
], UserAccessController.prototype, "replaceUserRoles", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.update'),
    (0, common_1.Post)(`users/${UUID_PARAM}/photo`),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        limits: {
            fileSize: profile_photo_util_1.PROFILE_PHOTO_MAX_BYTES,
        },
    })),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.UploadedFile)(new common_1.ParseFilePipeBuilder()
        .addFileTypeValidator({
        fileType: profile_photo_util_1.PROFILE_PHOTO_MIME_PATTERN,
    })
        .addMaxSizeValidator({
        maxSize: profile_photo_util_1.PROFILE_PHOTO_MAX_BYTES,
    })
        .build({
        errorHttpStatusCode: common_1.HttpStatus.BAD_REQUEST,
    }))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], UserAccessController.prototype, "uploadPhoto", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.update'),
    (0, common_1.Delete)(`users/${UUID_PARAM}/photo`),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], UserAccessController.prototype, "removePhoto", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('user_access.delete'),
    (0, common_1.Delete)(`users/${UUID_PARAM}`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], UserAccessController.prototype, "removeUser", null);
exports.UserAccessController = UserAccessController = __decorate([
    (0, common_1.Controller)('user-access'),
    __metadata("design:paramtypes", [user_access_service_1.UserAccessService])
], UserAccessController);
