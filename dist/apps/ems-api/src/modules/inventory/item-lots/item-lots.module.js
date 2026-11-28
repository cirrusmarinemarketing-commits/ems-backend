"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ItemLotsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const lot_entity_1 = require("./entities/lot.entity");
const lot_line_entity_1 = require("./entities/lot-line.entity");
const item_lots_controller_1 = require("./item-lots.controller");
const item_lots_service_1 = require("./item-lots.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: ItemLot/ItemSupplier (purchase-receipts entities,
// that module removed) and Supplier (procurement -- no longer used here;
// supplier is free text on the Round 1 Lot entity) replaced by the new
// Lot/LotLine entities over the Round 1 schema.
let ItemLotsModule = class ItemLotsModule {
};
exports.ItemLotsModule = ItemLotsModule;
exports.ItemLotsModule = ItemLotsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([inventory_item_entity_1.InventoryItem, lot_entity_1.Lot, lot_line_entity_1.LotLine, user_entity_1.User]),
            auth_module_1.AuthModule,
        ],
        controllers: [item_lots_controller_1.ItemLotsController],
        providers: [item_lots_service_1.ItemLotsService],
        exports: [item_lots_service_1.ItemLotsService],
    })
], ItemLotsModule);
