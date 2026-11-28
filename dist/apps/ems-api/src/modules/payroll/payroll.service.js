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
exports.PayrollRecordService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const payroll_record_entity_1 = require("./entities/payroll-record.entity");
const db_error_util_1 = require("../../common/db-error.util");
const attach_user_name_util_1 = require("../../common/attach-user-name.util");
function toNumericField(value) {
    return value === undefined ? undefined : value.toString();
}
let PayrollRecordService = class PayrollRecordService {
    constructor(payrollRecordRepository) {
        this.payrollRecordRepository = payrollRecordRepository;
    }
    attachNames(rows) {
        return (0, attach_user_name_util_1.attachUserNames)(this.payrollRecordRepository.manager, rows, (r) => r.employeeId, (r, name) => (r.employeeName = name));
    }
    async findAll(query = {}) {
        const where = {};
        if (query.employeeId)
            where.employeeId = query.employeeId;
        if (query.payrollPeriodId)
            where.payrollPeriodId = query.payrollPeriodId;
        if (query.status)
            where.status = query.status;
        const rows = await this.payrollRecordRepository.find({ where, order: { createdAt: 'DESC' } });
        return this.attachNames(rows);
    }
    async findOne(id) {
        const row = await this.payrollRecordRepository.findOne({ where: { id } });
        if (!row)
            return null;
        const [withName] = await this.attachNames([row]);
        return withName;
    }
    async getOrThrow(id) {
        const record = await this.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`PayrollRecord ${id} not found`);
        return record;
    }
    async create(dto) {
        const entity = this.payrollRecordRepository.create({
            employeeId: dto.employeeId,
            department: dto.department ?? null,
            role: dto.role ?? null,
            payPeriodStart: dto.payPeriodStart,
            payPeriodEnd: dto.payPeriodEnd,
            payDate: dto.payDate,
            payType: dto.payType,
            basicPay: dto.basicPay.toString(),
            overtime: toNumericField(dto.overtime) ?? null,
            bonus: toNumericField(dto.bonus) ?? null,
            commission: toNumericField(dto.commission) ?? null,
            allowances: toNumericField(dto.allowances) ?? null,
            taxDeduction: toNumericField(dto.taxDeduction) ?? null,
            socialSecurity: toNumericField(dto.socialSecurity) ?? null,
            healthInsurance: toNumericField(dto.healthInsurance) ?? null,
            otherDeductions: toNumericField(dto.otherDeductions) ?? null,
            hoursWorked: toNumericField(dto.hoursWorked) ?? null,
            hourlyRate: toNumericField(dto.hourlyRate) ?? null,
            notes: dto.notes ?? null,
            payrollPeriodId: dto.payrollPeriodId ?? null,
            adjustsRecordId: dto.adjustsRecordId ?? null,
            createdBy: dto.createdBy,
        });
        let saved;
        try {
            saved = await this.payrollRecordRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        const [withName] = await this.attachNames([saved]);
        return withName;
    }
    async update(id, dto) {
        const current = await this.getOrThrow(id);
        if (current.status === 'approved' || current.status === 'paid') {
            throw new common_1.ConflictException(`payroll_records ${id} is ${current.status} and frozen; insert an adjustment record instead (adjustsRecordId)`);
        }
        try {
            await this.payrollRecordRepository.update(id, {
                ...(dto.department !== undefined ? { department: dto.department } : {}),
                ...(dto.role !== undefined ? { role: dto.role } : {}),
                ...(dto.basicPay !== undefined ? { basicPay: dto.basicPay.toString() } : {}),
                ...(dto.overtime !== undefined ? { overtime: dto.overtime.toString() } : {}),
                ...(dto.bonus !== undefined ? { bonus: dto.bonus.toString() } : {}),
                ...(dto.commission !== undefined ? { commission: dto.commission.toString() } : {}),
                ...(dto.allowances !== undefined ? { allowances: dto.allowances.toString() } : {}),
                ...(dto.taxDeduction !== undefined ? { taxDeduction: dto.taxDeduction.toString() } : {}),
                ...(dto.socialSecurity !== undefined ? { socialSecurity: dto.socialSecurity.toString() } : {}),
                ...(dto.healthInsurance !== undefined ? { healthInsurance: dto.healthInsurance.toString() } : {}),
                ...(dto.otherDeductions !== undefined ? { otherDeductions: dto.otherDeductions.toString() } : {}),
                ...(dto.hoursWorked !== undefined ? { hoursWorked: dto.hoursWorked.toString() } : {}),
                ...(dto.hourlyRate !== undefined ? { hourlyRate: dto.hourlyRate.toString() } : {}),
                ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async remove(id) {
        const current = await this.getOrThrow(id);
        if (current.status !== 'draft') {
            throw new common_1.ConflictException(`payroll_records ${id} is ${current.status}; only draft records can be deleted`);
        }
        try {
            await this.payrollRecordRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    // draft/calculating -> calculated. Used both by a single-record recompute
    // and by hr.payroll_periods' bulk "calculate" action.
    async markCalculated(id) {
        await this.getOrThrow(id);
        try {
            await this.payrollRecordRepository.update(id, { status: 'calculated' });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async review(id, reviewedBy) {
        const current = await this.getOrThrow(id);
        if (current.status !== 'calculated') {
            throw new common_1.ConflictException(`payroll_records ${id} is ${current.status}; only calculated records can be reviewed`);
        }
        try {
            await this.payrollRecordRepository.update(id, { status: 'reviewed', reviewedAt: new Date(), reviewedBy });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    async approve(id, approvedBy) {
        const current = await this.getOrThrow(id);
        if (current.status !== 'reviewed') {
            throw new common_1.ConflictException(`payroll_records ${id} is ${current.status}; only reviewed records can be approved`);
        }
        try {
            await this.payrollRecordRepository.update(id, { status: 'approved', approvedAt: new Date(), approvedBy });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
    // hr.guard_payroll_finalization() is the real authority here: once
    // 'approved', it accepts a transition ONLY to 'paid' and rejects any other
    // field changing in the same statement (see schema.sql §31).
    async markPaid(id) {
        const current = await this.getOrThrow(id);
        if (current.status !== 'approved') {
            throw new common_1.ConflictException(`payroll_records ${id} is ${current.status}; only approved records can be marked paid`);
        }
        try {
            await this.payrollRecordRepository.update(id, { status: 'paid', paidAt: new Date() });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.getOrThrow(id);
    }
};
exports.PayrollRecordService = PayrollRecordService;
exports.PayrollRecordService = PayrollRecordService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(payroll_record_entity_1.PayrollRecord)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], PayrollRecordService);
