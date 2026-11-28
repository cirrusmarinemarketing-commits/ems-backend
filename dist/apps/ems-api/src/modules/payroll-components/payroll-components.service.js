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
exports.PayrollComponentService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const payroll_component_entity_1 = require("./entities/payroll-component.entity");
const db_error_util_1 = require("../../common/db-error.util");
let PayrollComponentService = class PayrollComponentService {
    constructor(repository) {
        this.repository = repository;
    }
    findAll() {
        return this.repository.find({ order: { name: 'ASC' } });
    }
    findOne(id) {
        return this.repository.findOne({ where: { id } });
    }
    findByCode(code) {
        return this.repository.findOne({ where: { code } });
    }
    async create(dto) {
        const entity = this.repository.create({
            code: dto.code,
            name: dto.name,
            componentType: dto.componentType,
            isStatutory: dto.isStatutory ?? false,
            isActive: true,
            description: dto.description ?? null,
            createdBy: dto.createdBy,
        });
        try {
            return await this.repository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        const existing = await this.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`PayrollComponent ${id} not found`);
        try {
            await this.repository.update({ id }, dto);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
};
exports.PayrollComponentService = PayrollComponentService;
exports.PayrollComponentService = PayrollComponentService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(payroll_component_entity_1.PayrollComponent)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], PayrollComponentService);
