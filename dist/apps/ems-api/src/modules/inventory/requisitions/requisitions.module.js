"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequisitionsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const requisition_entity_1 = require("./entities/requisition.entity");
const requisition_line_entity_1 = require("./entities/requisition-line.entity");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const requisitions_controller_1 = require("./requisitions.controller");
const requisitions_service_1 = require("./requisitions.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
const request_expiry_module_1 = require("../request-expiry/request-expiry.module");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: Warehouse/StockBalance removed -- no warehouse
// concept, and stock_balances is now the Round 1 views, queried directly
// by the stock-balances module, not needed here.
let RequisitionsModule = class RequisitionsModule {
};
exports.RequisitionsModule = RequisitionsModule;
exports.RequisitionsModule = RequisitionsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([requisition_entity_1.Requisition, requisition_line_entity_1.RequisitionLine, inventory_item_entity_1.InventoryItem, user_entity_1.User]),
            auth_module_1.AuthModule,
            request_expiry_module_1.RequestExpiryModule,
        ],
        controllers: [requisitions_controller_1.RequisitionsController],
        providers: [requisitions_service_1.RequisitionsService],
        exports: [requisitions_service_1.RequisitionsService],
    })
], RequisitionsModule);
