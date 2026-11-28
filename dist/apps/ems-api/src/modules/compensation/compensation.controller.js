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
exports.CompensationController = void 0;
const common_1 = require("@nestjs/common");
const compensation_service_1 = require("./compensation.service");
const create_compensation_dto_1 = require("./dto/create-compensation.dto");
const jwt_auth_guard_1 = require("../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../auth/decorators/require-permission.decorator");
const UUID_PARAM = ':id';
let CompensationController = class CompensationController {
    constructor(service) {
        this.service = service;
    }
    findAll(employeeId) {
        return this.service.findAll(employeeId);
    }
    // GET /compensation/current?employeeId=...&asOfDate=YYYY-MM-DD -- resolves
    // the salary that was/is effective as of that date. Registered before the
    // UUID :id route. Wrapped in an object, not a bare nullable body -- see
    // WorkSessionController.findActive for why a plain `null` return breaks a
    // frontend's `res.json()`.
    async findCurrent(employeeId, asOfDate) {
        if (!employeeId)
            throw new common_1.NotFoundException('employeeId query param is required');
        const current = await this.service.findAsOf(employeeId, asOfDate);
        return { current };
    }
    async findOne(id) {
        const record = await this.service.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`Compensation ${id} not found`);
        return record;
    }
    create(dto) {
        return this.service.create(dto);
    }
};
exports.CompensationController = CompensationController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('employeeId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CompensationController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.read'),
    (0, common_1.Get)('current'),
    __param(0, (0, common_1.Query)('employeeId')),
    __param(1, (0, common_1.Query)('asOfDate')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], CompensationController.prototype, "findCurrent", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], CompensationController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('payroll.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_compensation_dto_1.CreateCompensationDto]),
    __metadata("design:returntype", void 0)
], CompensationController.prototype, "create", null);
exports.CompensationController = CompensationController = __decorate([
    (0, common_1.Controller)('compensation'),
    __metadata("design:paramtypes", [compensation_service_1.CompensationService])
], CompensationController);
