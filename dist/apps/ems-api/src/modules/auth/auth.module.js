"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const typeorm_1 = require("@nestjs/typeorm");
const user_entity_1 = require("../user-access/entities/user.entity");
const user_account_entity_1 = require("../user-access/entities/user-account.entity");
const user_profile_entity_1 = require("../user-access/entities/user-profile.entity");
const auth_controller_1 = require("./auth.controller");
const auth_service_1 = require("./auth.service");
const permissions_service_1 = require("./permissions.service");
const jwt_auth_guard_1 = require("./guards/jwt-auth.guard");
const permission_guard_1 = require("./guards/permission.guard");
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                user_entity_1.User,
                user_account_entity_1.UserAccount,
                user_profile_entity_1.UserProfile,
            ]),
            config_1.ConfigModule,
            jwt_1.JwtModule.registerAsync({
                imports: [config_1.ConfigModule],
                inject: [config_1.ConfigService],
                useFactory: (config) => ({
                    secret: config.get('JWT_SECRET', 'dev-insecure-secret-change-me'),
                    signOptions: {
                        expiresIn: '24h',
                    },
                }),
            }),
        ],
        controllers: [
            auth_controller_1.AuthController,
        ],
        providers: [
            auth_service_1.AuthService,
            permissions_service_1.PermissionsService,
            jwt_auth_guard_1.JwtAuthGuard,
            permission_guard_1.PermissionGuard,
        ],
        exports: [
            jwt_auth_guard_1.JwtAuthGuard,
            permission_guard_1.PermissionGuard,
            permissions_service_1.PermissionsService,
            jwt_1.JwtModule,
        ],
    })
], AuthModule);
