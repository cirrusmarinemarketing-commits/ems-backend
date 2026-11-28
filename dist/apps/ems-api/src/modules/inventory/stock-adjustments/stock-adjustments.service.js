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
exports.StockAdjustmentsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const lot_entity_1 = require("../item-lots/entities/lot.entity");
const stock_adjustment_entity_1 = require("./entities/stock-adjustment.entity");
const stock_adjustment_line_entity_1 = require("./entities/stock-adjustment-line.entity");
const db_error_util_1 = require("../../../common/db-error.util");
const attach_user_name_util_1 = require("../../../common/attach-user-name.util");
const request_expiry_service_1 = require("../request-expiry/request-expiry.service");
// claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: "Following
// the requisitions module: create, list, get one, approve, reject
// (authentication only)." Shaped directly on requisitions.service.ts --
// create() reserves stock immediately (single named lot, via the
// stock_adjustment_lines insert trigger; the insert itself fails with a
// clean error if the lot doesn't have enough available quantity, caught
// below the same way createRequisition() catches the FIFO equivalent).
//
// "(authentication only)" applies to every route in this module, not a
// subset -- unlike Round 4's requisitions, where that phrase trailed a
// mixed list of already-permission-gated existing routes and genuinely
// new ones, every route here is new. The alternative reading (gate
// create/list/getOne with a PermissionGuard by analogy to requisitions)
// would require inventing permission codes that don't exist yet, which
// the standing rule forbids outright ("do not add, change, or remove any
// permission, role, or permission check anywhere") -- that rule, not the
// Round 4 precedent, is what actually settles this.
let StockAdjustmentsService = class StockAdjustmentsService {
    constructor(dataSource, requestExpiryService) {
        this.dataSource = dataSource;
        this.requestExpiryService = requestExpiryService;
    }
    async createAdjustment(dto, createdBy) {
        await this.requestExpiryService.expireStaleRequests();
        try {
            return await this.dataSource.transaction(async (manager) => {
                const itemsRepo = manager.getRepository(inventory_item_entity_1.InventoryItem);
                const lotsRepo = manager.getRepository(lot_entity_1.Lot);
                const adjustmentsRepo = manager.getRepository(stock_adjustment_entity_1.StockAdjustment);
                const linesRepo = manager.getRepository(stock_adjustment_line_entity_1.StockAdjustmentLine);
                const adjustment = await adjustmentsRepo.save(adjustmentsRepo.create({
                    createdBy,
                    status: stock_adjustment_entity_1.AdjustmentStatus.PENDING,
                    reason: dto.reason,
                    evidenceImagePath: dto.evidenceImagePath ?? null,
                }));
                const lines = [];
                for (const lineDto of dto.lines) {
                    const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
                    if (!part)
                        throw new common_1.NotFoundException(`Part ${lineDto.partId} not found`);
                    const lot = await lotsRepo.findOne({ where: { id: lineDto.lotId } });
                    if (!lot)
                        throw new common_1.NotFoundException(`Lot ${lineDto.lotId} not found`);
                    lines.push(await linesRepo.save(linesRepo.create({
                        adjustmentId: adjustment.id,
                        lotId: lineDto.lotId,
                        partId: lineDto.partId,
                        quantity: lineDto.quantity.toString(),
                    })));
                }
                return { adjustment, lines };
            });
        }
        catch (error) {
            if (error instanceof common_1.NotFoundException)
                throw error;
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async attachNames(adjustments) {
        const manager = this.dataSource.manager;
        await (0, attach_user_name_util_1.attachUserNames)(manager, adjustments, (a) => a.createdBy, (a, name) => (a.createdByName = name));
        await (0, attach_user_name_util_1.attachUserNames)(manager, adjustments, (a) => a.reviewedBy, (a, name) => (a.reviewedByName = name));
        return adjustments;
    }
    async findAll() {
        await this.requestExpiryService.expireStaleRequests();
        const adjustments = await this.dataSource.getRepository(stock_adjustment_entity_1.StockAdjustment).find({ order: { createdAt: 'DESC' } });
        return this.attachNames(adjustments);
    }
    // claude_prompt.txt ("Round 11"), Task 2: "Return the part details and
    // lot number for each line." -- joined here, not left as raw ids the
    // way requisition_lines are (requisitions.service.ts's own findOne()
    // relies on the frontend looking up the part master separately; this
    // module does the join itself since that's what was explicitly asked).
    async fetchLines(adjustmentId) {
        return this.dataSource.query(`
      SELECT
        sal.id, sal.lot_id AS "lotId", l.lot_no AS "lotNo",
        sal.part_id AS "partId", i.stock_code AS "stockCode", i.description,
        sal.quantity::text AS quantity
      FROM inventory.stock_adjustment_lines sal
      JOIN inventory.items i ON i.id = sal.part_id
      JOIN inventory.lots l ON l.id = sal.lot_id
      WHERE sal.adjustment_id = $1
      ORDER BY sal.created_at ASC
      `, [adjustmentId]);
    }
    async findOne(id) {
        await this.requestExpiryService.expireStaleRequests();
        const adjustment = await this.dataSource.getRepository(stock_adjustment_entity_1.StockAdjustment).findOne({ where: { id } });
        if (!adjustment)
            throw new common_1.NotFoundException(`Stock adjustment ${id} not found`);
        await this.attachNames([adjustment]);
        const lines = await this.fetchLines(id);
        return { ...adjustment, lines };
    }
    async approveAdjustment(id, reviewedBy) {
        await this.requestExpiryService.expireStaleRequests();
        const repo = this.dataSource.getRepository(stock_adjustment_entity_1.StockAdjustment);
        const adjustment = await repo.findOne({ where: { id } });
        if (!adjustment)
            throw new common_1.NotFoundException(`Stock adjustment ${id} not found`);
        if (adjustment.status !== stock_adjustment_entity_1.AdjustmentStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending stock adjustment can be approved');
        }
        adjustment.status = stock_adjustment_entity_1.AdjustmentStatus.APPROVED;
        adjustment.reviewedBy = reviewedBy;
        adjustment.reviewedAt = new Date();
        try {
            // inventory.stock_adjustments_on_status_change (database trigger)
            // does the real work on this same UPDATE: rejects if now() is past
            // expires_at, posts the negative stock_ledger rows, flips the
            // consumed reservations.
            return await repo.save(adjustment);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    async rejectAdjustment(id, reviewedBy) {
        const repo = this.dataSource.getRepository(stock_adjustment_entity_1.StockAdjustment);
        const adjustment = await repo.findOne({ where: { id } });
        if (!adjustment)
            throw new common_1.NotFoundException(`Stock adjustment ${id} not found`);
        if (adjustment.status !== stock_adjustment_entity_1.AdjustmentStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending stock adjustment can be rejected');
        }
        adjustment.status = stock_adjustment_entity_1.AdjustmentStatus.REJECTED;
        adjustment.reviewedBy = reviewedBy;
        adjustment.reviewedAt = new Date();
        try {
            return await repo.save(adjustment);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    // claude_prompt.txt ("Round 11"), Task 3: "The create form uses the
    // same search-then-choose pattern: search lots and their lines (stock
    // code, description, lot number, quantity remaining)." remainingQuantity
    // here is the AVAILABLE quantity (lot balance minus whatever of it is
    // already actively reserved) -- the same figure the create-time
    // reservation trigger itself enforces as the cap (see "Decisions
    // already made": "the balance minus what is already reserved"), not
    // the raw unreserved lot balance. Scoped to this module, not added to
    // item-lots -- only this round's new create form needs it.
    async searchLotLines(query) {
        const page = query.page ?? 1;
        const limit = query.limit ?? 20;
        const search = query.search;
        const whereClause = search ? `WHERE (i.stock_code ILIKE $1 OR i.description ILIKE $1 OR l.lot_no ILIKE $1)` : '';
        const searchParam = search ? [`%${search}%`] : [];
        const countRows = await this.dataSource.query(`
      SELECT COUNT(*)::text AS count
      FROM inventory.lot_lines ll
      JOIN inventory.lots l ON l.id = ll.lot_id
      JOIN inventory.items i ON i.id = ll.part_id
      ${whereClause}
      `, searchParam);
        const total = Number(countRows[0].count);
        const limitParamIndex = searchParam.length + 1;
        const offsetParamIndex = searchParam.length + 2;
        const data = await this.dataSource.query(`
      SELECT
        ll.id AS "lotLineId", l.id AS "lotId", l.lot_no AS "lotNo",
        i.id AS "partId", i.stock_code AS "stockCode", i.description,
        (COALESCE(lb.balance, 0) - COALESCE((
          SELECT SUM(sr.quantity) FROM inventory.stock_reservations sr
          WHERE sr.lot_id = l.id AND sr.part_id = i.id AND sr.status = 'active'
        ), 0))::text AS "remainingQuantity"
      FROM inventory.lot_lines ll
      JOIN inventory.lots l ON l.id = ll.lot_id
      JOIN inventory.items i ON i.id = ll.part_id
      LEFT JOIN inventory.part_lot_balances lb ON lb.lot_id = l.id AND lb.part_id = i.id
      ${whereClause}
      ORDER BY l.received_at DESC
      LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
      `, [...searchParam, limit, (page - 1) * limit]);
        return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    }
};
exports.StockAdjustmentsService = StockAdjustmentsService;
exports.StockAdjustmentsService = StockAdjustmentsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        request_expiry_service_1.RequestExpiryService])
], StockAdjustmentsService);
