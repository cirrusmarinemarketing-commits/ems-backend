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
exports.StockLedgerController = void 0;
const common_1 = require("@nestjs/common");
const stock_ledger_service_1 = require("./stock-ledger.service");
const stock_ledger_query_dto_1 = require("./dto/stock-ledger-query.dto");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
// Merge step 4a -- moved from inventory_sys's own StockLedgerController
// (GET /stock-ledger, GET /stock-ledger/:id, both previously unguarded
// there, not even JwtAuthGuard). Pure read-only append-only movement
// history. Same inventory.read gate as every other read endpoint in this
// module, matching the precedent v115 already set for companies/brands --
// no new permission code needed.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: GET /inventory/stock-movements (the separate,
// narrower-filtered route over the same table) is gone -- its module was
// removed in Step 2 (stock-movements' own table no longer exists either).
let StockLedgerController = class StockLedgerController {
    constructor(service) {
        this.service = service;
    }
    findAll(query) {
        return this.service.findAll(query);
    }
    findOne(id) {
        return this.service.findOne(id);
    }
};
exports.StockLedgerController = StockLedgerController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [stock_ledger_query_dto_1.StockLedgerQueryDto]),
    __metadata("design:returntype", void 0)
], StockLedgerController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('inventory.read'),
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], StockLedgerController.prototype, "findOne", null);
exports.StockLedgerController = StockLedgerController = __decorate([
    (0, common_1.Controller)('inventory/stock-ledger'),
    __metadata("design:paramtypes", [stock_ledger_service_1.StockLedgerService])
], StockLedgerController);
