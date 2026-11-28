"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserAccessModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const user_entity_1 = require("./entities/user.entity");
const user_access_controller_1 = require("./user-access.controller");
const user_access_service_1 = require("./user-access.service");
const invites_module_1 = require("./invites/invites.module");
const auth_module_1 = require("../auth/auth.module");
const storage_module_1 = require("../storage/storage.module");
// Imports AuthModule for JwtAuthGuard/PermissionGuard (to guard the new
// user CRUD routes) -- safe because AuthModule has no dependency back on
// UserAccessModule (see auth.module.ts's own comment). Exports
// UserAccessService so TeamMemberModule can create a login account inline
// during employee creation without duplicating user-creation logic.
// [Restore access_scope, make it editable, add profile photo upload]
// StorageModule added for UserAccessService's new uploadPhoto/removePhoto
// (decision 3) -- same shared StorageService TeamMemberModule now also
// imports, no circularity (see that module's own comment).
let UserAccessModule = class UserAccessModule {
};
exports.UserAccessModule = UserAccessModule;
exports.UserAccessModule = UserAccessModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_entity_1.User]), invites_module_1.UserInviteModule, auth_module_1.AuthModule, storage_module_1.StorageModule],
        controllers: [user_access_controller_1.UserAccessController],
        providers: [user_access_service_1.UserAccessService],
        exports: [user_access_service_1.UserAccessService],
    })
], UserAccessModule);
