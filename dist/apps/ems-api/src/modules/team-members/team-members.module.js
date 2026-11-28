"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamMemberModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const team_member_entity_1 = require("./entities/team-member.entity");
const team_members_controller_1 = require("./team-members.controller");
const team_members_service_1 = require("./team-members.service");
const auth_module_1 = require("../auth/auth.module");
const user_entity_1 = require("../user-access/entities/user.entity");
const storage_module_1 = require("../storage/storage.module");
// [Adapt ems-backend to the new core.users schema] UserAccessModule is no
// longer imported here -- TeamMemberService.create used to optionally
// create a brand-new login account inline via UserAccessService
// ("newUserAccount"); that concept is gone (decision 4), so this module no
// longer depends on UserAccessModule at all. AuthModule/User still needed
// so JwtAuthGuard/PermissionGuard can resolve their own User repository
// dependency in this module, same pattern as work-orders.module.ts.
// [Restore access_scope, make it editable, add profile photo upload]
// StorageModule added for TeamMemberService's new uploadPhoto/removePhoto
// (decision 3) -- no circularity: StorageModule only imports the User
// *entity* class and AuthModule, never UserAccessModule or this module.
let TeamMemberModule = class TeamMemberModule {
};
exports.TeamMemberModule = TeamMemberModule;
exports.TeamMemberModule = TeamMemberModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([team_member_entity_1.TeamMember, user_entity_1.User]), auth_module_1.AuthModule, storage_module_1.StorageModule],
        controllers: [team_members_controller_1.TeamMemberController],
        providers: [team_members_service_1.TeamMemberService],
        exports: [team_members_service_1.TeamMemberService],
    })
], TeamMemberModule);
