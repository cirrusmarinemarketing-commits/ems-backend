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
exports.PayrollPeriodController = void 0;
const common_1 = require("@nestjs/common");
const payroll_periods_service_1 = require("./payroll-periods.service");
const create_payroll_period_dto_1 = require("./dto/create-payroll-period.dto");
const update_payroll_period_dto_1 = require("./dto/update-payroll-period.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../auth/decorators/current-user.decorator");
const user_entity_1 = require("../user-access/entities/user.entity");
const UUID_PARAM = ':id';
let PayrollPeriodController = class PayrollPeriodController {
    constructor(service) {
        this.service = service;
    }
    findAll() {
        return this.service.findAll();
    }
    async findOne(id) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`PayrollPeriod ${id} not found`);
        return record;
    }
    create(dto) {
        return this.service.create(dto);
    }
    update(id, dto) {
        return this.service.update(id, dto);
    }
    async remove(id) {
        await this.service.remove(id);
    }
    // [Actor-trust fix] calculatedBy/userId used to be client-supplied DTO
    // fields (CalculatePayrollPeriodDto/StatusActorDto, both now deleted) --
    // any caller holding payroll.approve could record an arbitrary actor id.
    // Resolved from the authenticated caller instead, same as job-parts/
    // technician-reports' equivalent fixes. These routes were already
    // correctly gated on payroll.approve -- this only changes WHOSE id gets
    // recorded, not whether the call is allowed.
    calculate(id, user) {
        return this.service.calculate(id, user.id);
    }
    review(id, user) {
        return this.service.review(id, user.id);
    }
    approve(id, user) {
        return this.service.approve(id, user.id);
    }
    markPaid(id) {
        return this.service.markPaid(id);
    }
};
exports.PayrollPeriodController = PayrollPeriodController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.read'),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PayrollPeriodController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PayrollPeriodController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_payroll_period_dto_1.CreatePayrollPeriodDto]),
    __metadata("design:returntype", void 0)
], PayrollPeriodController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.update'),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_payroll_period_dto_1.UpdatePayrollPeriodDto]),
    __metadata("design:returntype", void 0)
], PayrollPeriodController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.delete'),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PayrollPeriodController.prototype, "remove", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.approve'),
    (0, common_1.Post)(`${UUID_PARAM}/calculate`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], PayrollPeriodController.prototype, "calculate", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.approve'),
    (0, common_1.Post)(`${UUID_PARAM}/review`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], PayrollPeriodController.prototype, "review", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.approve'),
    (0, common_1.Post)(`${UUID_PARAM}/approve`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], PayrollPeriodController.prototype, "approve", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.approve'),
    (0, common_1.Post)(`${UUID_PARAM}/pay`),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], PayrollPeriodController.prototype, "markPaid", null);
exports.PayrollPeriodController = PayrollPeriodController = __decorate([
    (0, common_1.Controller)('payroll-periods'),
    __metadata("design:paramtypes", [payroll_periods_service_1.PayrollPeriodService])
], PayrollPeriodController);
