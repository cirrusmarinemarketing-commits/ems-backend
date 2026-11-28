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
exports.PurchaseOrderLineService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const purchase_order_line_entity_1 = require("./entities/purchase-order-line.entity");
const db_error_util_1 = require("../../../common/db-error.util");
let PurchaseOrderLineService = class PurchaseOrderLineService {
    constructor(lineRepository) {
        this.lineRepository = lineRepository;
    }
    findAll() {
        return this.lineRepository.find();
    }
    findOne(id) {
        return this.lineRepository.findOne({ where: { id } });
    }
    async getOrThrow(id) {
        const record = await this.findOne(id);
        if (!record)
            throw new common_1.NotFoundException(`PurchaseOrderLine ${id} not found`);
        return record;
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
        await this.getOrThrow(id);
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
        return this.getOrThrow(id);
    }
    // Retired: receiving is now document-based (inventory.purchase_receipts).
    // quantity_received for a stock line (item_id set) can only be raised by
    // completing a purchase receipt that names this line via po_line_id --
    // the DB itself now rejects a direct UPDATE from here
    // (procurement.guard_po_line_receiving, unless called from inside that
    // one trigger's own transaction). Kept as an explicit, clearly-worded
    // rejection rather than removing the route outright -- the smaller
    // change of the two options, and a caller hitting this stale endpoint
    // gets pointed at the real flow instead of a bare 404.
    async receive(_id, _dto) {
        throw new common_1.BadRequestException('quantity_received can no longer be set directly. It is raised automatically when a purchase receipt ' +
            '(inventory.purchase_receipts) naming this line via po_line_id is completed -- see ' +
            'POST /inventory/purchase-receipts and POST /inventory/purchase-receipts/from-po/:poId.');
    }
    // procurement.guard_po_line_receiving (BEFORE DELETE) rejects deleting a
    // line that has already received any stock -- surfaced here as a 400.
    async remove(id) {
        await this.getOrThrow(id);
        try {
            await this.lineRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.PurchaseOrderLineService = PurchaseOrderLineService;
exports.PurchaseOrderLineService = PurchaseOrderLineService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(purchase_order_line_entity_1.PurchaseOrderLine)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], PurchaseOrderLineService);
