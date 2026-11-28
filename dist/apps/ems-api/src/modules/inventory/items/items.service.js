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
exports.InventoryItemService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const inventory_item_entity_1 = require("./entities/inventory-item.entity");
const db_error_util_1 = require("../../../common/db-error.util");
let InventoryItemService = class InventoryItemService {
    constructor(inventoryItemRepository, dataSource) {
        this.inventoryItemRepository = inventoryItemRepository;
        this.dataSource = dataSource;
    }
    async fetchRows(id) {
        const where = id ? 'WHERE i.id = $1' : '';
        const params = id ? [id] : [];
        return this.dataSource.query(`
      SELECT
        i.id, i.description, i.part_code, i.stock_code, i.unit_price,
        i.return_policy, i.image_path,
        i.created_at, i.updated_at, i.created_by, i.updated_by,
        i.company_id, comp.name AS company_name,
        i.category_id, cat.name AS category_name,
        i.unit_id, u.name AS unit_name, u.abbreviation AS unit_abbreviation,
        i.brand_id, b.name AS brand_name
      FROM inventory.items i
      LEFT JOIN inventory.item_categories cat ON cat.id = i.category_id
      LEFT JOIN core.companies comp ON comp.id = i.company_id
      LEFT JOIN inventory.units u ON u.id = i.unit_id
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      ${where}
      ORDER BY i.created_at DESC
      `, params);
    }
    // claude_prompt.txt ("Round 7"), Task 4: "The parts list may hold
    // thousands of rows, so do not load them into a dropdown... First check
    // whether the existing parts endpoint can search and paginate. If it
    // cannot, stop and tell me before changing the backend" -- it could
    // not (confirmed: findAll() took no query params at all); you then
    // authorized adding this. Search matches stock code, part code,
    // description, or brand name (the four fields Task 4 names), case-
    // insensitive, partial match.
    async fetchSearchRows(search, page, limit) {
        const whereClause = search ? 'WHERE (i.description ILIKE $1 OR i.part_code ILIKE $1 OR i.stock_code ILIKE $1 OR b.name ILIKE $1)' : '';
        const searchParam = search ? [`%${search}%`] : [];
        const countRows = await this.dataSource.query(`
      SELECT COUNT(*)::text AS count
      FROM inventory.items i
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      ${whereClause}
      `, searchParam);
        const total = Number(countRows[0].count);
        const limitParamIndex = searchParam.length + 1;
        const offsetParamIndex = searchParam.length + 2;
        const rows = await this.dataSource.query(`
      SELECT
        i.id, i.description, i.part_code, i.stock_code, i.unit_price,
        i.return_policy, i.image_path,
        i.created_at, i.updated_at, i.created_by, i.updated_by,
        i.company_id, comp.name AS company_name,
        i.category_id, cat.name AS category_name,
        i.unit_id, u.name AS unit_name, u.abbreviation AS unit_abbreviation,
        i.brand_id, b.name AS brand_name
      FROM inventory.items i
      LEFT JOIN inventory.item_categories cat ON cat.id = i.category_id
      LEFT JOIN core.companies comp ON comp.id = i.company_id
      LEFT JOIN inventory.units u ON u.id = i.unit_id
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      ${whereClause}
      ORDER BY i.created_at DESC
      LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
      `, [...searchParam, limit, (page - 1) * limit]);
        return { rows, total };
    }
    mapRow(r) {
        return {
            id: r.id,
            description: r.description,
            partCode: r.part_code,
            stockCode: r.stock_code,
            unitPrice: r.unit_price,
            returnPolicy: r.return_policy,
            imagePath: r.image_path,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
            createdBy: r.created_by,
            updatedBy: r.updated_by,
            companyId: r.company_id,
            companyName: r.company_name,
            categoryId: r.category_id,
            categoryName: r.category_name,
            unitId: r.unit_id,
            unit: r.unit_abbreviation ?? r.unit_name ?? '',
            unitName: r.unit_name,
            unitAbbreviation: r.unit_abbreviation,
            brandId: r.brand_id,
            brandName: r.brand_name,
        };
    }
    async findAll(query) {
        if (!query || query.page === undefined) {
            // Exactly the pre-Task-4 behavior: every existing caller (none of
            // which ever sends `page`) gets the identical plain array it always
            // got, `search` included -- only `?page=...` opts into the new
            // paginated shape below.
            return (await this.fetchRows()).map((r) => this.mapRow(r));
        }
        const page = query.page;
        const limit = query.limit ?? 20;
        const { rows, total } = await this.fetchSearchRows(query.search, page, limit);
        return {
            data: rows.map((r) => this.mapRow(r)),
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        };
    }
    async findOne(id) {
        const rows = await this.fetchRows(id);
        if (rows.length === 0)
            return null;
        return this.mapRow(rows[0]);
    }
    async create(dto) {
        try {
            const item = this.inventoryItemRepository.create({
                description: dto.description,
                partCode: dto.partCode,
                brandId: dto.brandId,
                categoryId: dto.categoryId,
                unitId: dto.unitId,
                companyId: dto.companyId,
                unitPrice: dto.unitPrice.toString(),
                returnPolicy: dto.returnPolicy,
                imagePath: dto.imagePath ?? null,
                createdBy: dto.createdBy,
            });
            const saved = await this.inventoryItemRepository.save(item);
            return (await this.findOne(saved.id));
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.inventoryItemRepository.update({ id }, {
                ...(dto.description !== undefined ? { description: dto.description } : {}),
                ...(dto.partCode !== undefined ? { partCode: dto.partCode } : {}),
                ...(dto.brandId !== undefined ? { brandId: dto.brandId } : {}),
                ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
                ...(dto.unitId !== undefined ? { unitId: dto.unitId } : {}),
                ...(dto.companyId !== undefined ? { companyId: dto.companyId } : {}),
                ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice.toString() } : {}),
                ...(dto.returnPolicy !== undefined ? { returnPolicy: dto.returnPolicy } : {}),
                ...(dto.imagePath !== undefined ? { imagePath: dto.imagePath } : {}),
                ...(dto.updatedBy !== undefined ? { updatedBy: dto.updatedBy } : {}),
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    // DB enforces the real protection here: item_id on job_parts/
    // quotation_lines/stock_ledger etc. is ON DELETE RESTRICT/SET NULL (or,
    // for stock_ledger, append-only with no cascade at all), so deleting an
    // item still referenced anywhere fails with a foreign-key violation
    // (translated to 409 by rethrowDbError), not silently orphaning history.
    async remove(id) {
        try {
            await this.inventoryItemRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.InventoryItemService = InventoryItemService;
exports.InventoryItemService = InventoryItemService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(inventory_item_entity_1.InventoryItem)),
    __param(1, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource])
], InventoryItemService);
