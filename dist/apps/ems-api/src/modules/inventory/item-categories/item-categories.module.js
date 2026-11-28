"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ItemCategoryModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const item_category_entity_1 = require("./entities/item-category.entity");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const item_categories_controller_1 = require("./item-categories.controller");
const item_categories_service_1 = require("./item-categories.service");
const auth_module_1 = require("../../auth/auth.module");
const user_entity_1 = require("../../user-access/entities/user.entity");
let ItemCategoryModule = class ItemCategoryModule {
};
exports.ItemCategoryModule = ItemCategoryModule;
exports.ItemCategoryModule = ItemCategoryModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([item_category_entity_1.ItemCategory, inventory_item_entity_1.InventoryItem, user_entity_1.User]), auth_module_1.AuthModule],
        controllers: [item_categories_controller_1.ItemCategoryController],
        providers: [item_categories_service_1.ItemCategoryService],
        exports: [item_categories_service_1.ItemCategoryService],
    })
], ItemCategoryModule);
