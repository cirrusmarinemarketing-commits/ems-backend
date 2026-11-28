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
exports.SupplierService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const supplier_entity_1 = require("./entities/supplier.entity");
const db_error_util_1 = require("../../../common/db-error.util");
let SupplierService = class SupplierService {
    constructor(supplierRepository) {
        this.supplierRepository = supplierRepository;
    }
    // [Merge step 6 -- batch 2] search/status params added -- lifted from
    // inventory_sys's own findAll(search?, status?), which
    // inventory_sys/frontend's AddLot.tsx/AddLotModal.tsx depend on for
    // their supplier-picker search box (confirmed live). Ordering switched
    // from createdAt DESC to name ASC to match -- this route had zero real
    // external callers before this task (confirmed live), so there was no
    // existing dependency on the old order to preserve.
    findAll(search, status) {
        return this.supplierRepository.find({
            where: {
                ...(search ? { name: (0, typeorm_2.ILike)(`%${search}%`) } : {}),
                ...(status ? { status: status } : {}),
            },
            order: { name: 'ASC' },
        });
    }
    findOne(id) {
        return this.supplierRepository.findOne({ where: { id } });
    }
    async create(dto) {
        try {
            const entity = this.supplierRepository.create({
                ...dto,
                rating: dto.rating?.toString(),
            });
            return await this.supplierRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.supplierRepository.update({ id }, {
                ...dto,
                rating: dto.rating?.toString(),
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    // DB protects this: procurement.quote_requests.awarded_supplier_id and
    // purchase_orders.supplier_id are ON DELETE SET NULL, so deleting a
    // supplier never orphans a foreign key -- it just clears the reference.
    async remove(id) {
        try {
            await this.supplierRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.SupplierService = SupplierService;
exports.SupplierService = SupplierService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(supplier_entity_1.Supplier)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], SupplierService);
