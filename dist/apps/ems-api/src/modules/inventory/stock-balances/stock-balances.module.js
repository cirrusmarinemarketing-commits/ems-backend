"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StockBalancesModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const stock_balances_controller_1 = require("./stock-balances.controller");
const stock_balances_service_1 = require("./stock-balances.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
const request_expiry_module_1 = require("../request-expiry/request-expiry.module");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: StockBalance entity removed -- its table is gone;
// the service now queries the Round 1 views directly via DataSource, no
// TypeOrmModule.forFeature entry needed for them.
let StockBalancesModule = class StockBalancesModule {
};
exports.StockBalancesModule = StockBalancesModule;
exports.StockBalancesModule = StockBalancesModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([user_entity_1.User]), auth_module_1.AuthModule, request_expiry_module_1.RequestExpiryModule],
        controllers: [stock_balances_controller_1.StockBalancesController],
        providers: [stock_balances_service_1.StockBalancesService],
        exports: [stock_balances_service_1.StockBalancesService],
    })
], StockBalancesModule);
