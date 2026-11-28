"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryItemModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const inventory_item_entity_1 = require("./entities/inventory-item.entity");
const items_controller_1 = require("./items.controller");
const items_service_1 = require("./items.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
// [Phase 1 — Authorization Hardening] AuthModule for JwtAuthGuard/
// PermissionGuard; TypeOrmModule.forFeature([User]) alongside it -- same
// pattern as every other guarded module in this task (see job-parts.module.ts
// for the fuller explanation). JobPartModule already imports this module
// (for the catalog-snapshot lookup in JobPartService.create()), so AuthModule
// ends up imported transitively there too -- no circularity, since
// AuthModule imports nothing back.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: StockBalance/ItemUnit/ItemLot/ItemEquivalentGroup
// removed -- they only existed here for getStockOverview(), which is
// removed too (see items.service.ts).
let InventoryItemModule = class InventoryItemModule {
};
exports.InventoryItemModule = InventoryItemModule;
exports.InventoryItemModule = InventoryItemModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([inventory_item_entity_1.InventoryItem, user_entity_1.User]),
            auth_module_1.AuthModule,
        ],
        controllers: [items_controller_1.InventoryItemController],
        providers: [items_service_1.InventoryItemService],
        exports: [items_service_1.InventoryItemService],
    })
], InventoryItemModule);
