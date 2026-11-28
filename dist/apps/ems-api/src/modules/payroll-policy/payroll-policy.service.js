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
exports.PayrollPolicyService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const payroll_policy_setting_entity_1 = require("./entities/payroll-policy-setting.entity");
const db_error_util_1 = require("../../common/db-error.util");
const bangkok_time_util_1 = require("../../common/bangkok-time.util");
let PayrollPolicyService = class PayrollPolicyService {
    constructor(repository) {
        this.repository = repository;
    }
    findAll() {
        return this.repository.find({ order: { effectiveDate: 'DESC' } });
    }
    findOne(id) {
        return this.repository.findOne({ where: { id } });
    }
    // "Current" as of a given date (defaults to today) = the row with the
    // latest effective_date <= that date. Used by the payroll calculation
    // engine to resolve which policy version applies to a given period.
    // [Fix check-in/check-out audit findings] Default changed from UTC-today
    // to Bangkok-today (toBangkokDateKey) -- see WorkingScheduleService.findAsOf's
    // own comment for the full reasoning; the same fix, applied identically
    // to all three `findAsOf()`-shaped services the audit found.
    findAsOf(asOfDate = (0, bangkok_time_util_1.toBangkokDateKey)(new Date())) {
        return this.repository.findOne({
            where: { effectiveDate: (0, typeorm_2.LessThanOrEqual)(asOfDate) },
            order: { effectiveDate: 'DESC' },
        });
    }
    async create(dto) {
        const entity = this.repository.create({
            effectiveDate: dto.effectiveDate,
            socialSecurityEmployeeRate: dto.socialSecurityEmployeeRate?.toString() ?? null,
            socialSecurityEmployerRate: dto.socialSecurityEmployerRate?.toString() ?? null,
            socialSecuritySalaryCap: dto.socialSecuritySalaryCap?.toString() ?? null,
            socialSecurityEligibleEmploymentTypes: dto.socialSecurityEligibleEmploymentTypes ?? ['full_time'],
            overtimeRateMultiplier: dto.overtimeRateMultiplier?.toString() ?? null,
            notes: dto.notes ?? null,
            createdBy: dto.createdBy,
        });
        try {
            return await this.repository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.PayrollPolicyService = PayrollPolicyService;
exports.PayrollPolicyService = PayrollPolicyService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(payroll_policy_setting_entity_1.PayrollPolicySetting)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], PayrollPolicyService);
