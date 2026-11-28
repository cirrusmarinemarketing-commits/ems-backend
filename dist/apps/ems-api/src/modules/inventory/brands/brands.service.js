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
exports.BrandService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const brand_entity_1 = require("./entities/brand.entity");
const db_error_util_1 = require("../../../common/db-error.util");
// [Merge step 6] Lifted from inventory_sys's own BrandsService --
// items.brand_id REFERENCES inventory.brands(id) with no ON DELETE clause
// (implicit RESTRICT, confirmed live), so remove() genuinely can hit an
// FK-in-use violation -- rethrowDbError turns that into a clean 409, same
// treatment every other ported service in this repo already uses (not
// inventory_sys's own custom "cannot be deleted because..." message, which
// no other ported module replicates either).
let BrandService = class BrandService {
    constructor(repository) {
        this.repository = repository;
    }
    findAll(search) {
        return this.repository.find({
            where: search ? { name: (0, typeorm_2.ILike)(`%${search}%`) } : {},
            order: { name: 'ASC' },
        });
    }
    async findOne(id) {
        const brand = await this.repository.findOne({ where: { id } });
        if (!brand) {
            throw new common_1.NotFoundException(`Brand ${id} not found`);
        }
        return brand;
    }
    async create(dto, createdBy) {
        const brand = this.repository.create({ ...dto, createdBy });
        try {
            return await this.repository.save(brand);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async update(id, dto) {
        const brand = await this.findOne(id);
        Object.assign(brand, dto);
        try {
            return await this.repository.save(brand);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async remove(id) {
        const brand = await this.findOne(id);
        try {
            await this.repository.remove(brand);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
        return { message: 'Brand deleted successfully', id };
    }
};
exports.BrandService = BrandService;
exports.BrandService = BrandService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(brand_entity_1.Brand)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], BrandService);
