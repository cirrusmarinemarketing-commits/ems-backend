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
exports.SupplierQuoteService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const supplier_quote_entity_1 = require("./entities/supplier-quote.entity");
const db_error_util_1 = require("../../../common/db-error.util");
let SupplierQuoteService = class SupplierQuoteService {
    constructor(supplierQuoteRepository) {
        this.supplierQuoteRepository = supplierQuoteRepository;
    }
    findAll() {
        return this.supplierQuoteRepository.find({ order: { createdAt: 'DESC' } });
    }
    findOne(id) {
        return this.supplierQuoteRepository.findOne({ where: { id } });
    }
    async create(dto) {
        try {
            const entity = this.supplierQuoteRepository.create({
                ...dto,
                taxRate: dto.taxRate?.toString(),
                rating: dto.rating?.toString(),
            });
            return await this.supplierQuoteRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.supplierQuoteRepository.update({ id }, {
                ...dto,
                taxRate: dto.taxRate?.toString(),
                rating: dto.rating?.toString(),
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    async remove(id) {
        try {
            await this.supplierQuoteRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.SupplierQuoteService = SupplierQuoteService;
exports.SupplierQuoteService = SupplierQuoteService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(supplier_quote_entity_1.SupplierQuote)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], SupplierQuoteService);
