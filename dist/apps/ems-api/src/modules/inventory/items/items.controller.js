"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryItemController = void 0;
const common_1 = require("@nestjs/common");
const items_service_1 = require("./items.service");
const create_inventory_item_dto_1 = require("./dto/create-inventory-item.dto");
const update_inventory_item_dto_1 = require("./dto/update-inventory-item.dto");
const items_query_dto_1 = require("./dto/items-query.dto");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
const UUID_PARAM = ':id';
// [Phase 1 — Authorization Hardening] Catalog/master-data management, not a
// job-part action -- deliberately gated on inventory.update (Owner/Admin/
// Manager only) for every mutation, even though Staff already holds
// inventory.create elsewhere in this task's scope (job-parts actions).
// Creating/editing a catalog item (cost, pricing, master record) is a
// Store/Admin function, distinct from a technician issuing/using/returning
// material against a job -- confirmed as the intended split, not left to
// inference.
let InventoryItemController = class InventoryItemController {
    constructor(service) {
        this.service = service;
    }
    findAll(query) {
        return this.service.findAll(query);
    }
    // claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
    // design"), Step 3: GET /inventory/items/stock-overview removed --
    // InventoryItemService.getStockOverview() was removed too (built on
    // tables Round 1 dropped; no renamed equivalent -- see items.service.ts).
    async findOne(id) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`InventoryItem ${id} not found`);
        return record;
    }
    create(dto) {
        return this.service.create(dto);
    }
    async update(id, dto) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`InventoryItem ${id} not found`);
        return this.service.update(id, dto);
    }
    async remove(id) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`InventoryItem ${id} not found`);
        await this.service.remove(id);
    }
};
exports.InventoryItemController = InventoryItemController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [items_query_dto_1.ItemsQueryDto]),
    __metadata("design:returntype", void 0)
], InventoryItemController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], InventoryItemController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.update'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_inventory_item_dto_1.CreateInventoryItemDto]),
    __metadata("design:returntype", void 0)
], InventoryItemController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.update'),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_inventory_item_dto_1.UpdateInventoryItemDto]),
    __metadata("design:returntype", Promise)
], InventoryItemController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.update'),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], InventoryItemController.prototype, "remove", null);
exports.InventoryItemController = InventoryItemController = __decorate([
    (0, common_1.Controller)('inventory/items'),
    __metadata("design:paramtypes", [items_service_1.InventoryItemService])
], InventoryItemController);
