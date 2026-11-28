"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StockAdjustmentsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const stock_adjustment_entity_1 = require("./entities/stock-adjustment.entity");
const stock_adjustment_line_entity_1 = require("./entities/stock-adjustment-line.entity");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const lot_entity_1 = require("../item-lots/entities/lot.entity");
const stock_adjustments_controller_1 = require("./stock-adjustments.controller");
const stock_adjustments_service_1 = require("./stock-adjustments.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
const request_expiry_module_1 = require("../request-expiry/request-expiry.module");
// claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: shaped
// directly on requisitions.module.ts. User is imported alongside
// AuthModule so JwtAuthGuard's own dependencies resolve -- the Round 7
// uploads.module.ts lesson (see inventory_new.md), applied proactively.
let StockAdjustmentsModule = class StockAdjustmentsModule {
};
exports.StockAdjustmentsModule = StockAdjustmentsModule;
exports.StockAdjustmentsModule = StockAdjustmentsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([stock_adjustment_entity_1.StockAdjustment, stock_adjustment_line_entity_1.StockAdjustmentLine, inventory_item_entity_1.InventoryItem, lot_entity_1.Lot, user_entity_1.User]),
            auth_module_1.AuthModule,
            request_expiry_module_1.RequestExpiryModule,
        ],
        controllers: [stock_adjustments_controller_1.StockAdjustmentsController],
        providers: [stock_adjustments_service_1.StockAdjustmentsService],
        exports: [stock_adjustments_service_1.StockAdjustmentsService],
    })
], StockAdjustmentsModule);
