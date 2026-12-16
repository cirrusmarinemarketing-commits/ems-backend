import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Lot } from '../item-lots/entities/lot.entity';
import { StockAdjustment, AdjustmentStatus, AdjustmentDirection } from './entities/stock-adjustment.entity';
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

// claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: shaped
// directly on requisitions.service.ts -- create() reserves stock
// immediately (single named lot, via the stock_adjustment_lines insert
// trigger; the insert itself fails with a clean error if the lot doesn't
// have enough available quantity, caught below the same way
// createRequisition() catches the FIFO equivalent).
//
// [v229 update] All five routes were originally authentication-only,
// reasoned at the time from "no permission codes exist yet for this
// feature" -- confirmed, on investigation, to be an incomplete premise:
// `core.permissions` already had a dormant `stock_adjustments.create`
// code, just never wired to this controller. v229 added the two missing
// actions (`.read`, `.approve`) and wired all five routes in
// stock-adjustments.controller.ts, plus the self-approval check below.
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
            // [Implement stock increase support, claude_prompt.txt]
            // requirement 2: an omitted direction means "decrease" -- the
            // only behavior this endpoint ever had before this round.
            // The DB column also defaults to 'decrease' independently
            // (defense in depth for any insert that bypasses this
            // service), but the explicit fallback here is what every
            // findAll()/findOne()/create() response actually reflects.
            direction: dto.direction ?? AdjustmentDirection.DECREASE,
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
    await attachUserNames(
      manager, adjustments, (a) => a.createdBy,
      (a, name) => (a.createdByName = name),
      (a, nickname) => (a.createdByNickname = nickname),
    );
    await attachUserNames(
      manager, adjustments, (a) => a.reviewedBy,
      (a, name) => (a.reviewedByName = name),
      (a, nickname) => (a.reviewedByNickname = nickname),
    );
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

  // claude_prompt.txt ("v229 -- Complete Stock Adjustment Authorization
  // and Lifecycle Security Remediation"), Section 4: `reviewedBy` is
  // already the authenticated caller's own id, resolved server-side by
  // the controller via @CurrentUser() -- never a client-supplied field,
  // so there is nothing to spoof here; this check only needs to compare
  // it against the adjustment's own `createdBy`, the canonical identity
  // already set the same way at creation time (never trusted from the
  // client either -- see createAdjustment() above). Checked BEFORE any
  // field mutation or repo.save() call, so no reservation/ledger/status
  // change can occur on a self-approval attempt. Deliberately NOT applied
  // to rejectAdjustment() below -- a creator withdrawing their own
  // pending adjustment is a normal self-service action, not the
  // separation-of-duties concern self-APPROVAL is; no existing business
  // policy anywhere in this codebase restricts self-rejection, and adding
  // that restriction here would be introducing a new rule beyond what's
  // established, which this round's own task explicitly cautions against.
  private assertNotSelfApproval(adjustment: StockAdjustment, reviewedBy: string): void {
    if (adjustment.createdBy === reviewedBy) {
      throw new ForbiddenException('You cannot approve a stock adjustment you created yourself', {
        errorCode: 'STOCK_ADJUSTMENT_SELF_APPROVAL_FORBIDDEN',
      });
    }
  }

  async approveAdjustment(id: string, reviewedBy: string): Promise<StockAdjustment> {
    await this.requestExpiryService.expireStaleRequests();
    const repo = this.dataSource.getRepository(StockAdjustment);
    const adjustment = await repo.findOne({ where: { id } });
    if (!adjustment) throw new NotFoundException(`Stock adjustment ${id} not found`);
    if (adjustment.status !== AdjustmentStatus.PENDING) {
      throw new BadRequestException('Only a pending stock adjustment can be approved');
    }
    this.assertNotSelfApproval(adjustment, reviewedBy);
    adjustment.status = AdjustmentStatus.APPROVED;
    adjustment.reviewedBy = reviewedBy;
    adjustment.reviewedAt = new Date();
    try {
      // inventory.stock_adjustments_on_status_change (database trigger)
      // does the real work on this same UPDATE: rejects if now() is past
      // expires_at; for a DECREASE adjustment, posts the negative
      // stock_ledger rows and flips the consumed reservations (unchanged
      // behavior). [Implement stock increase support, claude_prompt.txt]
      // for an INCREASE adjustment (migration
      // 1796205000000-StockAdjustmentDirection), the same trigger instead
      // posts one POSITIVE stock_ledger row per line directly (no
      // reservation to consume -- requirement 5 means none was ever
      // created at create time). This service method itself needs no
      // branch on direction: the approval guard (pending-only,
      // self-approval) and the save() call are identical for both.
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
  //
  // claude_prompt.txt ("v231 -- Inventory Item Activation and Reorder
  // Point Implementation"): this is this controller's own new-transaction
  // item picker (backing the Create Stock Adjustment form) -- excluded
  // inactive items for the same reason items.service.ts's
  // fetchSearchRows() does, a data-selection filter only, not an
  // authorization or lifecycle change ("do not change the existing Stock
  // Adjustment authorization or lifecycle behavior" is unaffected: this
  // touches only which rows this one SELECT returns, nothing about
  // create/approve/reject permission checks or the self-approval guard).
  async searchLotLines(
    query: LotLinesSearchQueryDto,
  ): Promise<{ data: LotLineSearchRow[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search;

    const conditions = ['i.is_active = true'];
    const searchParam: string[] = [];
    if (search) {
      searchParam.push(`%${search}%`);
      conditions.push('(i.stock_code ILIKE $1 OR i.description ILIKE $1 OR l.lot_no ILIKE $1)');
    }
    const whereClause = `WHERE ${conditions.join(' AND ')}`;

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
