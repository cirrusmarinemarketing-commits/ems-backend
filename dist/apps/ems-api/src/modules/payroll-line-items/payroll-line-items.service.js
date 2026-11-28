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
exports.PayrollLineItemService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const payroll_line_item_entity_1 = require("./entities/payroll-line-item.entity");
const payroll_record_entity_1 = require("../payroll/entities/payroll-record.entity");
const db_error_util_1 = require("../../common/db-error.util");
// Line items are only editable while the parent payroll record is still in
// draft/calculated -- once it moves to reviewed/approved/paid, the breakdown
// is part of the audited result and must stop changing even though nothing
// in the DB itself locks this table (only hr.payroll_records has the
// finalization guard trigger).
const EDITABLE_PARENT_STATUSES = ['draft', 'calculated'];
let PayrollLineItemService = class PayrollLineItemService {
    constructor(repository, payrollRecordRepository) {
        this.repository = repository;
        this.payrollRecordRepository = payrollRecordRepository;
    }
    findAll(payrollRecordId) {
        return this.repository.find({
            where: payrollRecordId ? { payrollRecordId } : {},
            order: { createdAt: 'ASC' },
        });
    }
    findOne(id) {
        return this.repository.findOne({ where: { id } });
    }
    async assertParentEditable(payrollRecordId) {
        const parent = await this.payrollRecordRepository.findOne({ where: { id: payrollRecordId } });
        if (!parent)
            throw new common_1.NotFoundException(`PayrollRecord ${payrollRecordId} not found`);
        if (!EDITABLE_PARENT_STATUSES.includes(parent.status)) {
            throw new common_1.ConflictException(`payroll_records ${payrollRecordId} is ${parent.status}; line items can only be added while draft/calculated`);
        }
        return parent;
    }
    async create(dto) {
        await this.assertParentEditable(dto.payrollRecordId);
        const entity = this.repository.create({
            payrollRecordId: dto.payrollRecordId,
            componentId: dto.componentId ?? null,
            componentCodeSnapshot: dto.componentCodeSnapshot,
            componentNameSnapshot: dto.componentNameSnapshot,
            componentType: dto.componentType,
            amount: dto.amount.toString(),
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
    async remove(id) {
        const existing = await this.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`PayrollLineItem ${id} not found`);
        await this.assertParentEditable(existing.payrollRecordId);
        try {
            await this.repository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.PayrollLineItemService = PayrollLineItemService;
exports.PayrollLineItemService = PayrollLineItemService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(payroll_line_item_entity_1.PayrollLineItem)),
    __param(1, (0, typeorm_1.InjectRepository)(payroll_record_entity_1.PayrollRecord)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository])
], PayrollLineItemService);
