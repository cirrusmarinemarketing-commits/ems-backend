"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SalesModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const sale_entity_1 = require("./entities/sale.entity");
const sale_line_entity_1 = require("./entities/sale-line.entity");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const sales_controller_1 = require("./sales.controller");
const sales_service_1 = require("./sales.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
const request_expiry_module_1 = require("../request-expiry/request-expiry.module");
let SalesModule = class SalesModule {
};
exports.SalesModule = SalesModule;
exports.SalesModule = SalesModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([sale_entity_1.Sale, sale_line_entity_1.SaleLine, inventory_item_entity_1.InventoryItem, user_entity_1.User]),
            auth_module_1.AuthModule,
            request_expiry_module_1.RequestExpiryModule,
        ],
        controllers: [sales_controller_1.SalesController],
        providers: [sales_service_1.SalesService],
        exports: [sales_service_1.SalesService],
    })
], SalesModule);
