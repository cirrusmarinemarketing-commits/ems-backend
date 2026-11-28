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
exports.StockAdjustmentsController = void 0;
const common_1 = require("@nestjs/common");
const stock_adjustments_service_1 = require("./stock-adjustments.service");
const create_stock_adjustment_dto_1 = require("./dto/create-stock-adjustment.dto");
const lot_lines_search_query_dto_1 = require("./dto/lot-lines-search-query.dto");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const user_entity_1 = require("../../user-access/entities/user.entity");
// claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: "create,
// list, get one, approve, reject (authentication only)." Every route
// here is new (see stock-adjustments.service.ts's own note on why this
// means JwtAuthGuard only, on all five, not a subset) -- no
// PermissionGuard, no @RequirePermission anywhere in this controller.
//
// lot-lines-search backs Task 3's create-form picker -- declared before
// :id so it isn't swallowed by the :id route.
let StockAdjustmentsController = class StockAdjustmentsController {
    constructor(service) {
        this.service = service;
    }
    searchLotLines(query) {
        return this.service.searchLotLines(query);
    }
    create(dto, user) {
        return this.service.createAdjustment(dto, user.id);
    }
    findAll() {
        return this.service.findAll();
    }
    findOne(id) {
        return this.service.findOne(id);
    }
    approve(id, user) {
        return this.service.approveAdjustment(id, user.id);
    }
    reject(id, user) {
        return this.service.rejectAdjustment(id, user.id);
    }
};
exports.StockAdjustmentsController = StockAdjustmentsController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)('lot-lines-search'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [lot_lines_search_query_dto_1.LotLinesSearchQueryDto]),
    __metadata("design:returntype", void 0)
], StockAdjustmentsController.prototype, "searchLotLines", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_stock_adjustment_dto_1.CreateStockAdjustmentDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], StockAdjustmentsController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], StockAdjustmentsController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], StockAdjustmentsController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(':id/approve'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], StockAdjustmentsController.prototype, "approve", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(':id/reject'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], StockAdjustmentsController.prototype, "reject", null);
exports.StockAdjustmentsController = StockAdjustmentsController = __decorate([
    (0, common_1.Controller)('inventory/stock-adjustments'),
    __metadata("design:paramtypes", [stock_adjustments_service_1.StockAdjustmentsService])
], StockAdjustmentsController);
