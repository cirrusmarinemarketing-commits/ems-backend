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
exports.SalesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const sale_entity_1 = require("./entities/sale.entity");
const sale_line_entity_1 = require("./entities/sale-line.entity");
const db_error_util_1 = require("../../../common/db-error.util");
const request_expiry_service_1 = require("../request-expiry/request-expiry.service");
const attach_user_name_util_1 = require("../../../common/attach-user-name.util");
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: same shape as RequisitionsService (Round 2).
// createSale() reserves stock immediately via the same FIFO trigger on
// sale_lines insert (inventory.sale_lines_reserve/fifo_reserve) --
// identical "insufficient stock" 400 behavior, same rethrowDbError
// handling, nothing re-implemented.
//
// claude_prompt.txt ("Round 4: Approval routes"): approveSale()/
// rejectSale() are now wired to real routes (see sales.controller.ts),
// protected only by JwtAuthGuard, no permission check of any kind --
// "Who is allowed to approve is not decided."
let SalesService = class SalesService {
    constructor(dataSource, requestExpiryService) {
        this.dataSource = dataSource;
        this.requestExpiryService = requestExpiryService;
    }
    async createSale(dto, createdBy) {
        // claude_prompt.txt (Task 4): "before any operation whose result
        // depends on it: ... creating a request (before the availability
        // check)."
        await this.requestExpiryService.expireStaleRequests();
        try {
            return await this.dataSource.transaction(async (manager) => {
                const itemsRepo = manager.getRepository(inventory_item_entity_1.InventoryItem);
                const salesRepo = manager.getRepository(sale_entity_1.Sale);
                const linesRepo = manager.getRepository(sale_line_entity_1.SaleLine);
                const sale = await salesRepo.save(salesRepo.create({
                    createdBy,
                    customerName: dto.customerName,
                    vesselName: dto.vesselName ?? null,
                    status: sale_entity_1.SaleStatus.PENDING,
                    evidenceImagePath: dto.evidenceImagePath ?? null,
                }));
                const lines = [];
                for (const lineDto of dto.lines) {
                    const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
                    if (!part)
                        throw new common_1.NotFoundException(`Part ${lineDto.partId} not found`);
                    // claude_prompt.txt (Round 1): "original price (from master at
                    // that time) and sold price (equal if not changed)."
                    const originalPrice = Number(part.unitPrice);
                    const soldPrice = lineDto.soldPrice ?? originalPrice;
                    const saved = await linesRepo.save(linesRepo.create({
                        saleId: sale.id,
                        partId: lineDto.partId,
                        quantity: lineDto.quantity.toString(),
                        originalPrice: originalPrice.toString(),
                        soldPrice: soldPrice.toString(),
                    }));
                    // Re-fetch rather than returning `saved` as-is -- line_total is
                    // a database-generated column, and (same lesson as
                    // item-lots.service.ts's create(), found there) TypeORM would
                    // otherwise echo back the caller's own unformatted numbers for
                    // the other fields too.
                    lines.push((await linesRepo.findOne({ where: { id: saved.id } })));
                }
                return { sale, lines };
            });
        }
        catch (error) {
            if (error instanceof common_1.NotFoundException)
                throw error;
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    // claude_prompt.txt ("Round 7"), Task 7: same as RequisitionsService's
    // own attachNames() -- createdByName/reviewedByName from core.users,
    // read-only.
    async attachNames(sales) {
        const manager = this.dataSource.manager;
        await (0, attach_user_name_util_1.attachUserNames)(manager, sales, (s) => s.createdBy, (s, name) => (s.createdByName = name));
        await (0, attach_user_name_util_1.attachUserNames)(manager, sales, (s) => s.reviewedBy, (s, name) => (s.reviewedByName = name));
        return sales;
    }
    async findAll() {
        await this.requestExpiryService.expireStaleRequests();
        const sales = await this.dataSource.getRepository(sale_entity_1.Sale).find({ order: { createdAt: 'DESC' } });
        return this.attachNames(sales);
    }
    async findOne(id) {
        await this.requestExpiryService.expireStaleRequests();
        const sale = await this.dataSource.getRepository(sale_entity_1.Sale).findOne({ where: { id } });
        if (!sale)
            throw new common_1.NotFoundException(`Sale ${id} not found`);
        await this.attachNames([sale]);
        const lines = await this.dataSource.getRepository(sale_line_entity_1.SaleLine).find({ where: { saleId: id } });
        return { ...sale, lines };
    }
    // claude_prompt.txt ("Round 4: Approval routes"): now wired to
    // POST /inventory/sales/:id/approve, JwtAuthGuard only. "Run the
    // existing expiry-on-read function before approving."
    async approveSale(id, reviewedBy) {
        await this.requestExpiryService.expireStaleRequests();
        const repo = this.dataSource.getRepository(sale_entity_1.Sale);
        const sale = await repo.findOne({ where: { id } });
        if (!sale)
            throw new common_1.NotFoundException(`Sale ${id} not found`);
        if (sale.status !== sale_entity_1.SaleStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending sale can be approved');
        }
        sale.status = sale_entity_1.SaleStatus.APPROVED;
        sale.reviewedBy = reviewedBy;
        sale.reviewedAt = new Date();
        try {
            // inventory.sales_on_status_change (database trigger) does the
            // real work on this same UPDATE: rejects if now() is past
            // expires_at, posts the stock_ledger rows, flips the consumed
            // reservations.
            return await repo.save(sale);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    // claude_prompt.txt ("Round 4: Approval routes"): now wired to
    // POST /inventory/sales/:id/reject. No expiry-flip call here -- only
    // ordered "before approving" (same reasoning as rejectRequisition()).
    async rejectSale(id, reviewedBy) {
        const repo = this.dataSource.getRepository(sale_entity_1.Sale);
        const sale = await repo.findOne({ where: { id } });
        if (!sale)
            throw new common_1.NotFoundException(`Sale ${id} not found`);
        if (sale.status !== sale_entity_1.SaleStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending sale can be rejected');
        }
        sale.status = sale_entity_1.SaleStatus.REJECTED;
        sale.reviewedBy = reviewedBy;
        sale.reviewedAt = new Date();
        try {
            return await repo.save(sale);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
};
exports.SalesService = SalesService;
exports.SalesService = SalesService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        request_expiry_service_1.RequestExpiryService])
], SalesService);
