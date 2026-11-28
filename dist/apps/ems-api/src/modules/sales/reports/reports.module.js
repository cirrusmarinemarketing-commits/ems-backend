"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const cost_profit_controller_1 = require("./cost-profit.controller");
const cost_profit_service_1 = require("./cost-profit.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
// JwtAuthGuard needs its own UserRepository resolvable in THIS module's
// injector context, not just AuthModule's -- same TypeOrmModule.forFeature
// duplication quotations.module.ts already carries for the same reason.
let ReportsModule = class ReportsModule {
};
exports.ReportsModule = ReportsModule;
exports.ReportsModule = ReportsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [cost_profit_controller_1.CostProfitController],
        providers: [cost_profit_service_1.CostProfitService],
    })
], ReportsModule);
