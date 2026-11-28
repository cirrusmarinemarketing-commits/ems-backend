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
exports.QuotationLineService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const quotation_line_entity_1 = require("./entities/quotation-line.entity");
const db_error_util_1 = require("../../../common/db-error.util");
let QuotationLineService = class QuotationLineService {
    constructor(lineRepository, dataSource) {
        this.lineRepository = lineRepository;
        this.dataSource = dataSource;
    }
    findAll() {
        return this.lineRepository.find({ order: { sortOrder: 'ASC' } });
    }
    findOne(id) {
        return this.lineRepository.findOne({ where: { id } });
    }
    async create(dto) {
        try {
            const entity = this.lineRepository.create({
                ...dto,
                quantity: dto.quantity.toString(),
                unitPrice: dto.unitPrice.toString(),
                unitCost: dto.unitCost?.toString(),
                unitCostForeign: dto.unitCostForeign?.toString(),
                exchangeRate: dto.exchangeRate?.toString(),
                markupPercent: dto.markupPercent?.toString(),
            });
            return await this.lineRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    // Implement -- Quotation Permissions & Accepted Immutability, Correction
    // 1 (v177): this check applies to update() ONLY. remove() below is
    // deliberately untouched -- the Delete Workflow (quotation and
    // quotation-line DELETE alike) is explicitly out of scope for this
    // task, and must not gain any new Accepted-status restriction here.
    async update(id, dto) {
        try {
            await this.dataSource.transaction(async (manager) => {
                const parent = await manager.query(`SELECT q.status FROM sales.quotations q
           JOIN sales.quotation_lines l ON l.quotation_id = q.id
           WHERE l.id = $1
           FOR UPDATE OF q`, [id]);
                if (!parent[0])
                    return;
                if (parent[0].status === 'accepted') {
                    throw new common_1.ForbiddenException('Quotation is accepted and cannot be modified', { errorCode: 'QUOTATION_ACCEPTED_IMMUTABLE' });
                }
                await manager.getRepository(quotation_line_entity_1.QuotationLine).update({ id }, {
                    ...dto,
                    quantity: dto.quantity?.toString(),
                    unitPrice: dto.unitPrice?.toString(),
                    unitCost: dto.unitCost?.toString(),
                    unitCostForeign: dto.unitCostForeign?.toString(),
                    exchangeRate: dto.exchangeRate?.toString(),
                    markupPercent: dto.markupPercent?.toString(),
                });
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    async remove(id) {
        try {
            await this.lineRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.QuotationLineService = QuotationLineService;
exports.QuotationLineService = QuotationLineService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(quotation_line_entity_1.QuotationLine)),
    __param(1, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource])
], QuotationLineService);
