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
exports.RecurringTemplateLineService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const recurring_template_line_entity_1 = require("./entities/recurring-template-line.entity");
const db_error_util_1 = require("../../../common/db-error.util");
let RecurringTemplateLineService = class RecurringTemplateLineService {
    constructor(lineRepository) {
        this.lineRepository = lineRepository;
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
            });
            return await this.lineRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.lineRepository.update({ id }, {
                ...dto,
                quantity: dto.quantity?.toString(),
                unitPrice: dto.unitPrice?.toString(),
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
exports.RecurringTemplateLineService = RecurringTemplateLineService;
exports.RecurringTemplateLineService = RecurringTemplateLineService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(recurring_template_line_entity_1.RecurringTemplateLine)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], RecurringTemplateLineService);
