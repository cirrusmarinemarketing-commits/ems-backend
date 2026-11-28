"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserInviteModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const user_invite_entity_1 = require("./entities/user-invite.entity");
const invites_controller_1 = require("./invites.controller");
const invites_service_1 = require("./invites.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../entities/user.entity");
let UserInviteModule = class UserInviteModule {
};
exports.UserInviteModule = UserInviteModule;
exports.UserInviteModule = UserInviteModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_invite_entity_1.UserInvite, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [invites_controller_1.UserInviteController],
        providers: [invites_service_1.UserInviteService],
        exports: [invites_service_1.UserInviteService],
    })
], UserInviteModule);
