import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Lot } from '../item-lots/entities/lot.entity';
import { StockAdjustment, AdjustmentStatus } from './entities/stock-adjustment.entity';
import { StockAdjustmentLine } from './entities/stock-adjustment-line.entity';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { LotLinesSearchQueryDto } from './dto/lot-lines-search-query.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { attachUserNames } from '../../../common/attach-user-name.util';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';

export type AdjustmentLineView = {
  id: string;
  lotId: string;
  lotNo: string;
  partId: string;
  stockCode: string;
  description: string;
  quantity: string;
};

export type LotLineSearchRow = {
  lotLineId: string;
  lotId: string;
  lotNo: string;
  partId: string;
  stockCode: string;
  description: string;
  remainingQuantity: string;
};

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
@Injectable()
export class StockAdjustmentsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly requestExpiryService: RequestExpiryService,
  ) {}

  async createAdjustment(dto: CreateStockAdjustmentDto, createdBy: string) {
    await this.requestExpiryService.expireStaleRequests();
    try {
      return await this.dataSource.transaction(async (manager) => {
        const itemsRepo = manager.getRepository(InventoryItem);
        const lotsRepo = manager.getRepository(Lot);
        const adjustmentsRepo = manager.getRepository(StockAdjustment);
        const linesRepo = manager.getRepository(StockAdjustmentLine);

        const adjustment = await adjustmentsRepo.save(
          adjustmentsRepo.create({
            createdBy,
            status: AdjustmentStatus.PENDING,
            reason: dto.reason,
            evidenceImagePath: dto.evidenceImagePath ?? null,
          }),
        );

        const lines: StockAdjustmentLine[] = [];
        for (const lineDto of dto.lines) {
          const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
          if (!part) throw new NotFoundException(`Part ${lineDto.partId} not found`);
          const lot = await lotsRepo.findOne({ where: { id: lineDto.lotId } });
          if (!lot) throw new NotFoundException(`Lot ${lineDto.lotId} not found`);

          lines.push(
            await linesRepo.save(
              linesRepo.create({
                adjustmentId: adjustment.id,
                lotId: lineDto.lotId,
                partId: lineDto.partId,
                quantity: lineDto.quantity.toString(),
              }),
            ),
          );
        }

        return { adjustment, lines };
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      rethrowDbError(error);
    }
  }

  private async attachNames(adjustments: StockAdjustment[]): Promise<StockAdjustment[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(manager, adjustments, (a) => a.createdBy, (a, name) => (a.createdByName = name));
    await attachUserNames(manager, adjustments, (a) => a.reviewedBy, (a, name) => (a.reviewedByName = name));
    return adjustments;
  }

  async findAll(): Promise<StockAdjustment[]> {
    await this.requestExpiryService.expireStaleRequests();
    const adjustments = await this.dataSource.getRepository(StockAdjustment).find({ order: { createdAt: 'DESC' } });
    return this.attachNames(adjustments);
  }

  // claude_prompt.txt ("Round 11"), Task 2: "Return the part details and
  // lot number for each line." -- joined here, not left as raw ids the
  // way requisition_lines are (requisitions.service.ts's own findOne()
  // relies on the frontend looking up the part master separately; this
  // module does the join itself since that's what was explicitly asked).
  private async fetchLines(adjustmentId: string): Promise<AdjustmentLineView[]> {
    return this.dataSource.query(
      `
      SELECT
        sal.id, sal.lot_id AS "lotId", l.lot_no AS "lotNo",
        sal.part_id AS "partId", i.stock_code AS "stockCode", i.description,
        sal.quantity::text AS quantity
      FROM inventory.stock_adjustment_lines sal
      JOIN inventory.items i ON i.id = sal.part_id
      JOIN inventory.lots l ON l.id = sal.lot_id
      WHERE sal.adjustment_id = $1
      ORDER BY sal.created_at ASC
      `,
      [adjustmentId],
    );
  }

  async findOne(id: string): Promise<StockAdjustment & { lines: AdjustmentLineView[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const adjustment = await this.dataSource.getRepository(StockAdjustment).findOne({ where: { id } });
    if (!adjustment) throw new NotFoundException(`Stock adjustment ${id} not found`);
    await this.attachNames([adjustment]);
    const lines = await this.fetchLines(id);
    return { ...adjustment, lines };
  }

  async approveAdjustment(id: string, reviewedBy: string): Promise<StockAdjustment> {
    await this.requestExpiryService.expireStaleRequests();
    const repo = this.dataSource.getRepository(StockAdjustment);
    const adjustment = await repo.findOne({ where: { id } });
    if (!adjustment) throw new NotFoundException(`Stock adjustment ${id} not found`);
    if (adjustment.status !== AdjustmentStatus.PENDING) {
      throw new BadRequestException('Only a pending stock adjustment can be approved');
    }
    adjustment.status = AdjustmentStatus.APPROVED;
    adjustment.reviewedBy = reviewedBy;
    adjustment.reviewedAt = new Date();
    try {
      // inventory.stock_adjustments_on_status_change (database trigger)
      // does the real work on this same UPDATE: rejects if now() is past
      // expires_at, posts the negative stock_ledger rows, flips the
      // consumed reservations.
      return await repo.save(adjustment);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async rejectAdjustment(id: string, reviewedBy: string): Promise<StockAdjustment> {
    const repo = this.dataSource.getRepository(StockAdjustment);
    const adjustment = await repo.findOne({ where: { id } });
    if (!adjustment) throw new NotFoundException(`Stock adjustment ${id} not found`);
    if (adjustment.status !== AdjustmentStatus.PENDING) {
      throw new BadRequestException('Only a pending stock adjustment can be rejected');
    }
    adjustment.status = AdjustmentStatus.REJECTED;
    adjustment.reviewedBy = reviewedBy;
    adjustment.reviewedAt = new Date();
    try {
      return await repo.save(adjustment);
    } catch (error) {
      rethrowDbError(error);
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
  async searchLotLines(
    query: LotLinesSearchQueryDto,
  ): Promise<{ data: LotLineSearchRow[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search;

    const whereClause = search ? `WHERE (i.stock_code ILIKE $1 OR i.description ILIKE $1 OR l.lot_no ILIKE $1)` : '';
    const searchParam = search ? [`%${search}%`] : [];

    const countRows: { count: string }[] = await this.dataSource.query(
      `
      SELECT COUNT(*)::text AS count
      FROM inventory.lot_lines ll
      JOIN inventory.lots l ON l.id = ll.lot_id
      JOIN inventory.items i ON i.id = ll.part_id
      ${whereClause}
      `,
      searchParam,
    );
    const total = Number(countRows[0].count);

    const limitParamIndex = searchParam.length + 1;
    const offsetParamIndex = searchParam.length + 2;
    const data: LotLineSearchRow[] = await this.dataSource.query(
      `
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
      `,
      [...searchParam, limit, (page - 1) * limit],
    );

    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }
}
