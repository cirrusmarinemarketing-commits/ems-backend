"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ClientAccessTokenModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const client_access_token_entity_1 = require("./entities/client-access-token.entity");
const access_tokens_controller_1 = require("./access-tokens.controller");
const access_tokens_service_1 = require("./access-tokens.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let ClientAccessTokenModule = class ClientAccessTokenModule {
};
exports.ClientAccessTokenModule = ClientAccessTokenModule;
exports.ClientAccessTokenModule = ClientAccessTokenModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([client_access_token_entity_1.ClientAccessToken, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [access_tokens_controller_1.ClientAccessTokenController],
        providers: [access_tokens_service_1.ClientAccessTokenService],
        exports: [access_tokens_service_1.ClientAccessTokenService],
    })
], ClientAccessTokenModule);
