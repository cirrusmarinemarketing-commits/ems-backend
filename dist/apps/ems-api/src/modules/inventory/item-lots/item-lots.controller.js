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
exports.ItemLotsController = void 0;
const common_1 = require("@nestjs/common");
const item_lots_service_1 = require("./item-lots.service");
const create_lot_dto_1 = require("./dto/create-lot.dto");
const update_lot_dto_1 = require("./dto/update-lot.dto");
const lots_query_dto_1 = require("./dto/lots-query.dto");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const user_entity_1 = require("../../user-access/entities/user.entity");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten for the Round 1 design -- create (receive)
// and read only, no update/delete (see item-lots.service.ts's own note on
// why). Gated inventory.update, same tier the previous item-lots module's
// create() already used -- receiving needs no approval, so this is
// deliberately not the gated approve tier.
//
// claude_prompt.txt ("Round 10: Lots and suppliers"): findAll/findOne/
// create keep the exact same inventory.read/inventory.update guards
// Round 2 already put on them -- not touched. The new update() route
// below is "protected only by the existing authentication; no permission
// checks" -- JwtAuthGuard alone, same reasoning as every other round
// that introduced a genuinely new route with no prior permission
// decision to preserve.
let ItemLotsController = class ItemLotsController {
    constructor(itemLotsService) {
        this.itemLotsService = itemLotsService;
    }
    findAll(query) {
        return this.itemLotsService.findAll(query);
    }
    findOne(id) {
        return this.itemLotsService.findOne(id);
    }
    create(dto, user) {
        return this.itemLotsService.create(dto, user.id);
    }
    update(id, dto, user) {
        return this.itemLotsService.update(id, dto, user.id);
    }
};
exports.ItemLotsController = ItemLotsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [lots_query_dto_1.LotsQueryDto]),
    __metadata("design:returntype", void 0)
], ItemLotsController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ItemLotsController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.update'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_lot_dto_1.CreateLotDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], ItemLotsController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Patch)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_lot_dto_1.UpdateLotDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], ItemLotsController.prototype, "update", null);
exports.ItemLotsController = ItemLotsController = __decorate([
    (0, common_1.Controller)('inventory/item-lots'),
    __metadata("design:paramtypes", [item_lots_service_1.ItemLotsService])
], ItemLotsController);
