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
exports.CostProfitController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
const cost_profit_service_1 = require("./cost-profit.service");
let CostProfitController = class CostProfitController {
    constructor(service) {
        this.service = service;
    }
    getCostProfit(month, statuses) {
        return this.service.getCostProfitReport(month, statuses);
    }
    // claude_prompt.txt ("Cost & Profit report ... monthly Dashboard"), 1.2.
    getCostProfitMonthly(month, months) {
        return this.service.getMonthlyCostProfitReport(month, months);
    }
};
exports.CostProfitController = CostProfitController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.reports.read'),
    (0, common_1.Get)('cost-profit'),
    __param(0, (0, common_1.Query)('month')),
    __param(1, (0, common_1.Query)('statuses')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], CostProfitController.prototype, "getCostProfit", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.reports.read'),
    (0, common_1.Get)('cost-profit/monthly'),
    __param(0, (0, common_1.Query)('month')),
    __param(1, (0, common_1.Query)('months')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], CostProfitController.prototype, "getCostProfitMonthly", null);
exports.CostProfitController = CostProfitController = __decorate([
    (0, common_1.Controller)('sales/reports'),
    __metadata("design:paramtypes", [cost_profit_service_1.CostProfitService])
], CostProfitController);
