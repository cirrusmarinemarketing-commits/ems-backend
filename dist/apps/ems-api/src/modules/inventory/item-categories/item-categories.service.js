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
exports.ItemCategoryService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const item_category_entity_1 = require("./entities/item-category.entity");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const db_error_util_1 = require("../../../common/db-error.util");
// [Merge step 6] Lifted from inventory_sys's own ItemCategoriesService.
// items.category_id is ON DELETE SET NULL (confirmed live) -- a plain
// delete would succeed and silently orphan items from their category, so
// remove() keeps the same app-level in-use guard inventory_sys's own
// service has, not just relying on the DB.
let ItemCategoryService = class ItemCategoryService {
    constructor(repository, itemsRepository) {
        this.repository = repository;
        this.itemsRepository = itemsRepository;
    }
    findAll() {
        return this.repository.find({
            relations: { parent: true, children: true },
            order: { name: 'ASC' },
        });
    }
    async findOne(id) {
        const category = await this.repository.findOne({
            where: { id },
            relations: { parent: true, children: true },
        });
        if (!category) {
            throw new common_1.NotFoundException(`Item category ${id} not found`);
        }
        return category;
    }
    async create(dto) {
        const category = this.repository.create(dto);
        try {
            return await this.repository.save(category);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async update(id, dto) {
        const category = await this.findOne(id);
        Object.assign(category, dto);
        try {
            return await this.repository.save(category);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async remove(id) {
        const category = await this.findOne(id);
        const itemsUsingCategory = await this.itemsRepository.count({ where: { categoryId: id } });
        if (itemsUsingCategory > 0) {
            throw new common_1.BadRequestException(`${itemsUsingCategory} item(s) use this category — reassign them first.`);
        }
        try {
            await this.repository.remove(category);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
        return { message: 'Item category deleted successfully', id };
    }
};
exports.ItemCategoryService = ItemCategoryService;
exports.ItemCategoryService = ItemCategoryService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(item_category_entity_1.ItemCategory)),
    __param(1, (0, typeorm_1.InjectRepository)(inventory_item_entity_1.InventoryItem)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository])
], ItemCategoryService);
