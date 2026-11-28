import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, FindOptionsWhere, In, Repository } from 'typeorm';
import { JobPart } from './entities/job-part.entity';
import { JobPartUsage } from './entities/job-part-usage.entity';
import { JobPartStockReservation } from './entities/job-part-stock-reservation.entity';
import { InventoryItemService } from '../inventory/items/items.service';
import { CreateJobPartDto, JobPartSource } from './dto/create-job-part.dto';
import { UpdateJobPartDto } from './dto/update-job-part.dto';
import { RequestJobPartDto } from './dto/request-job-part.dto';
import { IssueJobPartDto } from './dto/issue-job-part.dto';
import { UseJobPartDto } from './dto/use-job-part.dto';
import { ReturnJobPartDto } from './dto/return-job-part.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { WorkOrderService } from '../work-orders/work-orders.service';
import { WorkOrderStatus } from '../work-orders/dto/create-work-order.dto';
import { StockReservationsService } from '../inventory/stock-reservations/stock-reservations.service';
import { StockReservationReferenceType } from '../inventory/stock-reservations/entities/stock-reservation.entity';
import { WorkSessionService } from '../work-sessions/work-sessions.service';

export interface FindJobPartsQuery {
  workOrderId?: string;
  technicianReportId?: string;
  // [Session-scoped job parts] Narrows to one hr.work_sessions row --
  // combinable with workOrderId/workOrderIds (the frontend always sends
  // both when it knows them), never a replacement scoping dimension of
  // its own with separate permission logic.
  workSessionId?: string;
  // [Phase 1 — Authorization Hardening] Used only by the controller's
  // no-filter-given branch to scope an otherwise-unfiltered list to the
  // caller's own assigned Work Orders, instead of returning every Job Part
  // company-wide. Never combined with workOrderId in practice (the
  // controller picks one or the other).
  workOrderIds?: string[];
}

// [Job Parts / Actual Usage] One row per (part, technician-report-or-line-
// item) -- a Work Order with an "additional" line created after its
// "planned" one, or with several technicians each recording their own
// usage of the same catalog item, legitimately has MULTIPLE job_parts rows
// referencing the same item_id for one Work Order. This is the
// Work-Order-level rollup across all of them: grouped by item_id (falling
// back to partName+partNo for a non-catalog part, since those have no
// item_id to group by), summing quantities and -- critically -- summing
// each row's own GENERATED total_cost (quantity_used * unit_cost), never
// recomputing cost from a group-level "quantity used" against a single
// unit price, since different rows for "the same" part can legitimately
// have been snapshotted at different unit costs (e.g. a price change
// between the planned and the additional request).
export interface JobPartSummaryGroup {
  groupKey: string;
  itemId: string | null;
  partName: string;
  partNo: string | null;
  unit: string;
  quantityRequested: number;
  quantityIssued: number;
  quantityUsed: number;
  quantityReturned: number;
  materialCost: number;
  customerPrice: number;
  rowCount: number;
  rowIds: string[];
  // [Job Parts / Work-Order-Centric Usage, v31] "Optionally show the
  // attribution: Technician A -- 2, Technician B -- 3, Technician C -- 1."
  // Aggregated from operations.job_part_usages across every row in this
  // group (a group can span more than one job_parts row -- a planned line
  // plus a separate additional one -- and a technician may have
  // contributed to either), never from job_parts.quantity_used directly.
  usageByTechnician: { teamMemberId: string; quantity: number }[];
  // [Phase 4 — Work-Order-centric Use Parts view, read-only] The portion of
  // this group's quantityUsed NOT accounted for by any real
  // operations.job_part_usages row -- exclusively the pre-v31 legacy
  // pattern (quantity_used written directly to job_parts before the
  // per-technician ledger existed, PROGRESS_LOG.md v50's audit found 17
  // such rows, zero of them WO-misattributed). Never guessed at a
  // per-technician level; this is a group-level remainder only
  // (quantityUsed minus the sum of usageByTechnician), so the two numbers
  // always add up to the true total without inventing who did it.
  unattributedUsage: number;
}

export interface JobPartWorkOrderSummary {
  workOrderId: string;
  groups: JobPartSummaryGroup[];
  totalMaterialCost: number;
  totalCustomerPrice: number;
}

// [Phase 4 — Work-Order-centric Use Parts view, read-only] One entry in a
// single job_parts row's usage history -- either a real, attributed
// operations.job_part_usages row, or (when none exist at all for a row
// whose quantity_used > 0 -- the pre-v31 legacy pattern, PROGRESS_LOG.md
// v50) a single synthetic marker carrying the full quantity_used with no
// technician identity, per claude_prompt.txt's explicit "Unattributed /
// Historical Usage... do not invent a technician" instruction. Never
// written to the database -- computed at read time only, from data that
// already exists.
export interface JobPartUsageEntry {
  id: string | null;
  jobPartId: string;
  teamMemberId: string | null;
  quantity: number;
  occurredAt: string | null;
  notes: string | null;
  unattributed: boolean;
}

@Injectable()
export class JobPartService {
  private readonly logger = new Logger(JobPartService.name);

  constructor(
    @InjectRepository(JobPart)
    private readonly jobPartRepository: Repository<JobPart>,
    // [Job Parts / Work-Order-Centric Usage, v31] The per-technician
    // attribution ledger -- see JobPartUsage's own doc comment. use()
    // writes here (never touching job_parts.quantity_used directly
    // anymore -- a DB trigger keeps that column, and everything derived
    // from it, in sync automatically).
    @InjectRepository(JobPartUsage)
    private readonly jobPartUsageRepository: Repository<JobPartUsage>,
    // [Stock Reservations] The active-link table between a job_part and
    // whatever inventory.stock_reservations row(s) back it -- see that
    // entity's own comment.
    @InjectRepository(JobPartStockReservation)
    private readonly jobPartStockReservationRepository: Repository<JobPartStockReservation>,
    private readonly inventoryItemService: InventoryItemService,
    // [Merge step 4g] Direct in-process call to StockReservationsService --
    // warehouses/stock_reservations now live in this same app, so this is a
    // same-process method call, not a cross-service HTTP request through
    // InventoryClientService/the ems-service account any more (that whole
    // layer is retired, see PROGRESS_LOG.md). Every call through it is
    // still best-effort from this service's point of view -- see
    // reserveForJobPart/consumeReservationsForJobPart/
    // releaseReservationsForJobPart below for how failures are handled.
    private readonly stockReservationsService: StockReservationsService,
    // [Job Parts / Actual Usage] Read-only, to check "is the target Work
    // Order completed" before accepting new consumption (create/issue/use)
    // -- symmetric with the existing completed-Work-Order guards on Job
    // Check-in (§43.2) and now Check-in for a Project (§45.5). WorkOrderModule
    // doesn't import JobPartModule (only a comment references it), so this
    // introduces no circular dependency.
    private readonly workOrderService: WorkOrderService,
    // [Session-scoped job parts] Read-only, to auto-detect "does this
    // caller currently have an active (checked-in, not yet checked-out)
    // work session for the Work Order this part is being created against"
    // -- see create()'s own comment. WorkSessionModule doesn't import
    // JobPartModule (confirmed against its own module file), so this
    // introduces no circular dependency.
    private readonly workSessionService: WorkSessionService,
    // [v64 — Job Parts Stock Integration] Used only for issue()'s
    // transaction (lock + validate stock availability, then update, all
    // atomically) and two small read-only lookups (warehouse
    // existence/active-status). No new entity/repository registered for
    // this -- same "raw parameterized query via DataSource" pattern
    // InventoryItemService (v62) already established for a read model
    // that doesn't warrant a full entity.
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  findAll(query: FindJobPartsQuery = {}): Promise<JobPart[]> {
    const where: FindOptionsWhere<JobPart> = {};
    if (query.workOrderId) where.workOrderId = query.workOrderId;
    if (query.technicianReportId) where.technicianReportId = query.technicianReportId;
    if (query.workOrderIds) where.workOrderId = In(query.workOrderIds);
    if (query.workSessionId) where.workSessionId = query.workSessionId;
    return this.jobPartRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  // [Job Parts / Actual Usage] "Work Order summary should show aggregated
  // totals and actual material cost." Reused by GET /job-parts/summary and
  // by the completed-Work-Order restriction checks below (both need "every
  // job_parts row for this Work Order").
  async summaryForWorkOrder(workOrderId: string): Promise<JobPartWorkOrderSummary> {
    const rows = await this.jobPartRepository.find({ where: { workOrderId }, order: { createdAt: 'ASC' } });
    const groups = new Map<string, JobPartSummaryGroup>();
    const rowIdToGroupKey = new Map<string, string>();
    for (const row of rows) {
      const key = row.itemId ?? `custom:${row.partName}|${row.partNo ?? ''}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          groupKey: key,
          itemId: row.itemId,
          partName: row.partName,
          partNo: row.partNo,
          unit: row.unit,
          quantityRequested: 0,
          quantityIssued: 0,
          quantityUsed: 0,
          quantityReturned: 0,
          materialCost: 0,
          customerPrice: 0,
          rowCount: 0,
          rowIds: [],
          usageByTechnician: [],
          unattributedUsage: 0,
        };
        groups.set(key, group);
      }
      group.quantityRequested += Number(row.quantityRequested);
      group.quantityIssued += Number(row.quantityIssued);
      group.quantityUsed += Number(row.quantityUsed);
      group.quantityReturned += Number(row.quantityReturned);
      // total_cost/total_customer_price are GENERATED as quantity_used *
      // unit_cost/unit_sell_price (schema.sql) -- summing them, not
      // recomputing from the group's aggregate quantityUsed, is what keeps
      // this correct across rows snapshotted at different unit costs.
      group.materialCost += Number(row.totalCost ?? 0);
      group.customerPrice += Number(row.totalCustomerPrice ?? 0);
      group.rowCount += 1;
      group.rowIds.push(row.id);
      rowIdToGroupKey.set(row.id, key);
    }

    // [v31] One query for every technician's contribution across every row
    // on this Work Order, then folded into whichever group each row
    // belongs to -- a group spanning a planned row AND a separate
    // additional row correctly combines both rows' own attributions.
    if (rows.length > 0) {
      const usages = await this.jobPartUsageRepository.find({ where: { jobPartId: In(rows.map((r) => r.id)) } });
      const byGroupAndTechnician = new Map<string, number>();
      for (const usage of usages) {
        const groupKey = rowIdToGroupKey.get(usage.jobPartId);
        if (!groupKey) continue;
        const mapKey = `${groupKey}::${usage.teamMemberId}`;
        byGroupAndTechnician.set(mapKey, (byGroupAndTechnician.get(mapKey) ?? 0) + Number(usage.quantity));
      }
      for (const [mapKey, quantity] of byGroupAndTechnician) {
        const [groupKey, teamMemberId] = mapKey.split('::');
        groups.get(groupKey)!.usageByTechnician.push({ teamMemberId, quantity });
      }
    }

    // [Phase 4] Whatever quantityUsed isn't covered by any real
    // per-technician row is the legacy/unattributed remainder -- a
    // group-level number, never split across invented technicians.
    // Clamped at 0 in case of floating-point noise; it should never go
    // negative by construction (usageByTechnician can't exceed
    // quantityUsed -- the DB trigger keeps them in lockstep for every row
    // that has any job_part_usages at all).
    for (const group of groups.values()) {
      const attributed = group.usageByTechnician.reduce((sum, u) => sum + u.quantity, 0);
      group.unattributedUsage = Math.max(0, group.quantityUsed - attributed);
    }

    const groupList = [...groups.values()];
    return {
      workOrderId,
      groups: groupList,
      totalMaterialCost: groupList.reduce((sum, g) => sum + g.materialCost, 0),
      totalCustomerPrice: groupList.reduce((sum, g) => sum + g.customerPrice, 0),
    };
  }

  // [v31] The full, ordered event log behind one job_parts row's
  // quantity_used -- who contributed how much, when. Used for an
  // on-demand "show attribution history" detail, not eagerly loaded into
  // every list/summary response.
  findUsagesForJobPart(jobPartId: string): Promise<JobPartUsage[]> {
    return this.jobPartUsageRepository.find({ where: { jobPartId }, order: { occurredAt: 'ASC' } });
  }

  // [Phase 4 — Work-Order-centric Use Parts view, read-only] Same data as
  // findUsagesForJobPart(), but closes the one real gap PROGRESS_LOG.md
  // v50's audit found: a job_parts row can have quantity_used > 0 with
  // ZERO job_part_usages rows (the pre-v31 pattern, written before the
  // per-technician ledger existed -- 17 such rows, none WO-misattributed).
  // findUsagesForJobPart() would silently return [] for those, which reads
  // identically to "never used" -- indistinguishable from a row that
  // genuinely has zero usage. This method makes the distinction explicit:
  // real rows are returned as-is (unattributed:false); a row with no
  // ledger rows but real quantity_used gets exactly one synthetic marker
  // carrying that quantity with no technician identity
  // (unattributed:true, teamMemberId:null) -- never split, never guessed,
  // per claude_prompt.txt's explicit instruction not to infer a
  // technician from timestamps/sessions/assignments/reports. Read-only:
  // no row is ever written here, in either case.
  async usageBreakdownForJobPart(jobPartId: string): Promise<JobPartUsageEntry[]> {
    const jobPart = await this.getOrThrow(jobPartId);
    const usages = await this.findUsagesForJobPart(jobPartId);

    if (usages.length > 0) {
      return usages.map((u) => ({
        id: u.id,
        jobPartId: u.jobPartId,
        teamMemberId: u.teamMemberId,
        quantity: Number(u.quantity),
        occurredAt: u.occurredAt.toISOString(),
        notes: u.notes,
        unattributed: false,
      }));
    }

    const quantityUsed = Number(jobPart.quantityUsed);
    if (quantityUsed <= 0) return [];

    return [
      {
        id: null,
        jobPartId,
        teamMemberId: null,
        quantity: quantityUsed,
        occurredAt: jobPart.usedAt?.toISOString() ?? null,
        notes: null,
        unattributed: true,
      },
    ];
  }

  // [Job Parts / Actual Usage] "Completed Work Orders must follow the
  // existing lifecycle restrictions." A completed Work Order shouldn't
  // accept NEW consumption -- a brand new job_parts line, a fresh issuance,
  // or additional recorded usage -- the same "reopen it first" pattern
  // already established for Check-in (§43.2)/Check-out completion (§43.3).
  // Deliberately NOT applied to return()/cancel(): reconciling material
  // that's already out (returning unused stock, cancelling a line that was
  // never fulfilled) only ever moves consumption DOWN, and blocking it
  // would trap physical inventory against a Work Order nobody can reopen
  // just to give stock back.
  private async assertWorkOrderNotCompleted(workOrderId: string | null | undefined, action: string): Promise<void> {
    if (!workOrderId) return;
    const workOrder = await this.workOrderService.findOne(workOrderId);
    if (workOrder?.status === WorkOrderStatus.COMPLETED) {
      throw new ConflictException(
        `Work Order ${workOrderId} is completed and cannot ${action} -- move it back to an active status (e.g. in_progress) first.`,
      );
    }
  }

  findOne(id: string): Promise<JobPart | null> {
    return this.jobPartRepository.findOne({ where: { id } });
  }

  // [Close submit-lock gap] The real authority is the DB trigger
  // (guard_job_part_session_report_lock, migration
  // JobPartsSubmitLockGap) -- this is only the friendlier app-level error
  // ahead of it, same "app checks first, DB is the real authority"
  // pattern as assertWorkOrderNotCompleted above. A row with no
  // work_session_id at all (planning-ahead parts, or ones attached only
  // via technicianReportId/workOrderId) is never affected -- there's no
  // session-scoped report to lock against.
  private async assertSessionReportNotLocked(workSessionId: string | null, action: string): Promise<void> {
    if (!workSessionId) return;
    const rows: { status: string }[] = await this.dataSource.query(
      `SELECT status FROM operations.technician_reports WHERE work_session_id = $1 LIMIT 1`,
      [workSessionId],
    );
    if (rows.length > 0 && rows[0].status !== 'draft') {
      throw new ConflictException(
        `The Technician Report for this Work Session has already been submitted -- Job Parts for it are locked and can no longer ${action}.`,
      );
    }
  }

  // [v64 — Job Parts Stock Integration] Real existence + active-status
  // check against inventory.warehouses -- "validate the warehouse exists
  // and is active" is an application-layer responsibility (there is no DB
  // CHECK enforcing "only active warehouses may be referenced," confirmed
  // live against schema_dump.sql). Runs inside the same transaction/
  // manager as the caller when one is passed, so it sees a consistent
  // snapshot; the plain DataSource is used for return()'s much lighter
  // (non-stock-affecting) lookup.
  private async assertWarehouseActive(runner: DataSource | EntityManager, warehouseId: string): Promise<void> {
    const rows: { status: string }[] = await runner.query(`SELECT status FROM inventory.warehouses WHERE id = $1`, [warehouseId]);
    if (rows.length === 0) throw new NotFoundException(`Warehouse ${warehouseId} not found`);
    if (rows[0].status !== 'active') throw new BadRequestException(`Warehouse ${warehouseId} is not active`);
  }

  // [v64 — Job Parts Stock Integration / Phase 6 transaction correctness]
  // `SELECT ... FOR UPDATE` locks every inventory.stock_balances row for
  // this item+warehouse -- both the lot_id IS NULL aggregate row
  // inventory.sync_stock_balance() actually UPDATEs for a Job-Part-driven
  // movement (operations.job_parts_stock_movement() never sets a lot_id,
  // so that trigger always lands on the aggregate row, never a per-lot
  // one), AND every real per-lot row. Locking the per-lot rows too is
  // unnecessary for what this transaction itself writes (it will only ever
  // touch the aggregate row), but harmless -- it's the read this lock
  // guards that needs all of them (see the availability comment below),
  // and locking a superset is still safe. Held for the rest of the
  // enclosing transaction (must be called with the SAME `manager` the
  // subsequent job_parts UPDATE runs through -- see issue() below), so a
  // second, concurrent issue() against the same item+warehouse blocks here
  // until the first one commits or rolls back. This is what actually
  // prevents two concurrent over-issues from both reading the same
  // "sufficient" snapshot and both proceeding -- inventory.stock_balances.
  // quantity_on_hand has no DB-level nonnegative CHECK (confirmed against
  // schema_dump.sql), so without this lock the race would be real, not
  // hypothetical.
  //
  // [Fix — by_lot "never issued before" bug, found in v73] Used to filter
  // `AND lot_id IS NULL`, reading only the aggregate row. A by_lot item's
  // real stock lives in per-lot rows (one per lot, none of them NULL) --
  // the aggregate row doesn't exist at all until something posts a
  // lot_id-less movement against this item+warehouse for the first time
  // (job_parts_stock_movement() is exactly such a movement, which is
  // circular: the very check gating a job_part's first issue required a
  // row that only a job_part issue would ever create). Confirmed live: a
  // by_lot item that had real stock split across 2 lots and had never been
  // issued via Job Parts failed this check with "0 available" even though
  // 10 units genuinely sat in its lots. Fix: drop the `lot_id IS NULL`
  // filter and sum every row for this item_id+warehouse_id, matching
  // inventory_sys's own GET /items/stock-overview aggregation
  // (items.service.ts getStockOverview(), v70) -- same reasoning applies
  // here: a lot-tracked item can have several stock_balances rows, and
  // "available" has to mean their combined total, not whichever single row
  // happens to exist. This is safe to combine with the aggregate row
  // (rather than double-counting) because nothing else ever writes to a
  // per-lot row from job_parts-driven activity -- job_parts_stock_movement()
  // never carries a lot_id, so its deltas only ever land in the aggregate
  // row, strictly separate from whatever receiving/other lot-aware flows
  // put into the per-lot rows.
  private async assertSufficientStockLocked(manager: EntityManager, itemId: string, warehouseId: string, quantity: number): Promise<void> {
    const rows: { quantity_on_hand: string; quantity_reserved: string }[] = await manager.query(
      `SELECT quantity_on_hand, quantity_reserved FROM inventory.stock_balances
       WHERE item_id = $1 AND warehouse_id = $2 FOR UPDATE`,
      [itemId, warehouseId],
    );
    const available = rows.reduce((sum, r) => sum + Number(r.quantity_on_hand) - Number(r.quantity_reserved), 0);
    if (available < quantity) {
      throw new BadRequestException(`Insufficient stock in the selected warehouse: ${available} available, ${quantity} requested.`);
    }
  }

  private async getOrThrow(id: string): Promise<JobPart> {
    const record = await this.findOne(id);
    if (!record) throw new NotFoundException(`JobPart ${id} not found`);
    return record;
  }

  // Planned/requested only -- the DB's insert-boundary trigger
  // (enforce_job_part_insert_status) would reject anything else anyway; this
  // just gives a friendlier error and picks the one correct status per
  // source instead of asking the caller to know the rule.
  private initialStatus(source: JobPartSource): 'planned' | 'requested' {
    return source === JobPartSource.PLANNED ? 'planned' : 'requested';
  }

  // [Stock Reservations] "Reserve when a job_parts row is created (or
  // updated) with a non-null work_order_id/item_id/warehouse_id and a
  // status that isn't yet issued/used/returned/cancelled" (claude_prompt.txt).
  // Called AFTER the local job_parts write has already committed -- kept
  // as a separate step, not folded into that same transaction, even though
  // [Merge step 4g] made this an in-process call rather than a real HTTP
  // call to a separate service: reserveStock()'s own failure mode
  // (insufficient combined stock across every lot, a real business
  // outcome, not a bug) must stay something this method can catch and log
  // without rolling back the job_parts write that already succeeded --
  // changing that would be a real behavior change this task doesn't call
  // for. Best-effort: any failure (now a thrown NotFoundException/
  // BadRequestException from StockReservationsService instead of an HTTP
  // non-2xx, same .message shape either way) is only logged -- the
  // job_parts row this was called for already exists/was already updated
  // regardless, and simply ends up with no reservation rows.
  //
  // Skips reserving if a reservation already exists for this job_part_id
  // (checked via the join table) -- create() can never have one yet, but
  // update() can be called more than once while a row is still planned/
  // requested, and this keeps a second update() from reserving the same
  // material twice. Changing warehouseId after a reservation already
  // exists does NOT move/re-reserve it -- out of scope here (see
  // PROGRESS_LOG.md for why).
  private async reserveForJobPart(jobPart: JobPart): Promise<void> {
    const eligible =
      !!jobPart.workOrderId &&
      !!jobPart.itemId &&
      !!jobPart.warehouseId &&
      !['issued', 'used', 'returned', 'cancelled'].includes(jobPart.status);
    if (!eligible) return;

    const existing = await this.jobPartStockReservationRepository.count({ where: { jobPartId: jobPart.id } });
    if (existing > 0) return;

    try {
      const result = await this.stockReservationsService.create({
        itemId: jobPart.itemId!,
        warehouseId: jobPart.warehouseId!,
        quantity: Number(jobPart.quantityRequested),
        referenceType: StockReservationReferenceType.WORK_ORDER,
        referenceId: jobPart.workOrderId!,
      });
      const links = result.reservations.map((r) =>
        this.jobPartStockReservationRepository.create({
          jobPartId: jobPart.id,
          stockReservationId: r.id,
        }),
      );
      await this.jobPartStockReservationRepository.save(links);
    } catch (err) {
      this.logger.warn(
        `Could not reserve stock for job_part ${jobPart.id} (item ${jobPart.itemId}, warehouse ${jobPart.warehouseId}, qty ${jobPart.quantityRequested}): ${(err as Error).message}`,
      );
    }
  }

  // [Stock Reservations] "Consume when the job_part's status becomes
  // issued -- release every reservation linked to it via the join table."
  // Called after issue()'s transaction has already committed. Deletes the
  // join row for each reservation it SUCCESSFULLY consumes (this table only
  // tracks currently-active links, not history -- the stock_reservations
  // row itself keeps the permanent record with status='consumed'); a
  // reservation that fails to consume keeps its join row, so a later
  // top-up issue() call naturally retries it instead of the failure being
  // silently lost.
  private async consumeReservationsForJobPart(jobPartId: string): Promise<void> {
    const links = await this.jobPartStockReservationRepository.find({ where: { jobPartId } });
    for (const link of links) {
      try {
        await this.stockReservationsService.consume(link.stockReservationId);
        await this.jobPartStockReservationRepository.delete({ id: link.id });
      } catch (err) {
        this.logger.warn(
          `Could not consume stock reservation ${link.stockReservationId} for job_part ${jobPartId}: ${(err as Error).message}`,
        );
      }
    }
  }

  // [Stock Reservations] "Release when a job_part that had reservations is
  // deleted/cancelled before ever being issued." Same success/failure
  // handling as consumeReservationsForJobPart -- delete the join row on a
  // successful release, leave it in place (for a later retry / manual
  // cleanup) on failure. remove() must call this BEFORE actually deleting
  // the job_part row (ON DELETE CASCADE would otherwise remove the join
  // rows before this method ever gets to look them up).
  private async releaseReservationsForJobPart(jobPartId: string): Promise<void> {
    const links = await this.jobPartStockReservationRepository.find({ where: { jobPartId } });
    for (const link of links) {
      try {
        await this.stockReservationsService.release(link.stockReservationId);
        await this.jobPartStockReservationRepository.delete({ id: link.id });
      } catch (err) {
        this.logger.warn(
          `Could not release stock reservation ${link.stockReservationId} for job_part ${jobPartId}: ${(err as Error).message}`,
        );
      }
    }
  }

  // [Session-scoped job parts] "Whenever a job part is created while its
  // creator currently has an active (checked-in, not yet checked-out)
  // work session for the same Work Order, set work_session_id to that
  // session automatically." Resolved here rather than trusted from the
  // client for the common case: idx_work_sessions_one_open_per_employee
  // guarantees at most one active session per employee, so
  // WorkSessionService.findActive() is the exact "does this caller have
  // an active session right now" lookup MyWorkPage's own checkout flow
  // already relies on -- just called server-side against the caller's
  // real identity instead of trusted from the request. Explicit
  // dto.workSessionId (see that field's own comment) always wins over
  // this auto-detection when given.
  private async resolveWorkSessionId(dto: CreateJobPartDto, callerTeamMemberId: string | null): Promise<string | null> {
    if (dto.workSessionId) return dto.workSessionId;
    if (!dto.workOrderId || !callerTeamMemberId) return null;
    const activeSession = await this.workSessionService.findActive(callerTeamMemberId);
    if (activeSession && activeSession.workOrderId === dto.workOrderId) {
      return activeSession.id;
    }
    return null;
  }

  // [Phase 3 — Job Parts redesign] createdBy is now a required parameter
  // resolved server-side by the controller from the authenticated caller
  // (@CurrentUser()), never trusted from the request body -- closes the
  // actor-identity trust gap the Stage-1 audit flagged (job-parts.service.ts
  // used to write dto.createdBy verbatim). CreateJobPartDto.createdBy still
  // exists on the wire (the frontend still sends it) but is ignored here.
  // [Session-scoped job parts] callerTeamMemberId is new -- resolved by the
  // controller the same way issue()/use()/return() already resolve it, used
  // only to auto-detect an active session (see resolveWorkSessionId above);
  // null is a valid, common value (a caller with no hr.team_members row,
  // e.g. an admin planning ahead) and simply skips auto-detection.
  async create(dto: CreateJobPartDto, createdBy: string, callerTeamMemberId: string | null = null): Promise<JobPart> {
    if (!dto.workOrderId && !dto.technicianReportId) {
      throw new BadRequestException('job_parts requires workOrderId, technicianReportId, or both');
    }
    if (dto.quantityPlanned !== undefined && dto.source !== JobPartSource.PLANNED) {
      throw new BadRequestException('quantityPlanned may only be set when source is "planned"');
    }
    await this.assertWorkOrderNotCompleted(dto.workOrderId, 'accept a new Job Part line');

    let partName = dto.partName;
    let partNo = dto.partNo;
    let unit = dto.unit;
    let unitCost = dto.unitCost;
    let unitSellPrice = dto.unitSellPrice;

    if (dto.itemId) {
      const item = await this.inventoryItemService.findOne(dto.itemId);
      if (!item) throw new NotFoundException(`InventoryItem ${dto.itemId} not found`);
      // Snapshot from the catalog item wherever the caller didn't override it
      // (INVENTORY_PARTS_PROPOSAL.md §6) -- an explicit value on the request
      // always wins, e.g. a negotiated one-off price.
      partName = partName ?? item.partName;
      partNo = partNo ?? item.partNo ?? undefined;
      unit = unit ?? item.unit;
      unitCost = unitCost ?? Number(item.unitCost);
      unitSellPrice = unitSellPrice ?? Number(item.unitSellPrice);
    }

    if (!partName || !unit || unitCost === undefined || unitSellPrice === undefined) {
      throw new BadRequestException(
        'partName, unit, unitCost, and unitSellPrice are required when itemId is not given (no catalog item to snapshot them from)',
      );
    }

    const workSessionId = await this.resolveWorkSessionId(dto, callerTeamMemberId);
    await this.assertSessionReportNotLocked(workSessionId, 'be added');

    const entity = this.jobPartRepository.create({
      workOrderId: dto.workOrderId ?? null,
      technicianReportId: dto.technicianReportId ?? null,
      workSessionId,
      itemId: dto.itemId ?? null,
      partName,
      partNo: partNo ?? null,
      unit,
      source: dto.source,
      status: this.initialStatus(dto.source),
      quantityPlanned: dto.quantityPlanned?.toString() ?? null,
      quantityRequested: dto.quantityRequested.toString(),
      unitCost: unitCost.toString(),
      unitSellPrice: unitSellPrice.toString(),
      requestedBy: dto.requestedBy ?? null,
      warehouseId: dto.warehouseId ?? null,
      createdBy,
    });

    let saved: JobPart;
    try {
      saved = await this.jobPartRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }

    // [Stock Reservations] Outside the try/catch above on purpose -- the
    // job_parts row already exists at this point regardless of what
    // happens next; see reserveForJobPart's own comment.
    await this.reserveForJobPart(saved);
    return saved;
  }

  // Only while nothing has been issued yet -- app-layer guard, not DB-backed
  // (see update-job-part.dto.ts). Once Store has issued anything, the ask is
  // locked; use the action endpoints from here on.
  async update(id: string, dto: UpdateJobPartDto): Promise<JobPart> {
    const current = await this.getOrThrow(id);
    if (!['planned', 'requested'].includes(current.status)) {
      throw new ConflictException(
        `job_parts ${id} is ${current.status}; only planned/requested lines can have their details edited`,
      );
    }
    await this.assertSessionReportNotLocked(current.workSessionId, 'be edited');
    try {
      await this.jobPartRepository.update(
        { id },
        {
          ...dto,
          quantityRequested: dto.quantityRequested?.toString(),
          unitCost: dto.unitCost?.toString(),
          unitSellPrice: dto.unitSellPrice?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    const updated = await this.getOrThrow(id);
    // [Stock Reservations] Only meaningfully does anything the first time
    // warehouseId becomes non-null while nothing's reserved yet -- see
    // reserveForJobPart's own comment for the exact eligibility/skip rules.
    await this.reserveForJobPart(updated);
    return updated;
  }

  async request(id: string, dto: RequestJobPartDto): Promise<JobPart> {
    const current = await this.getOrThrow(id);
    await this.assertSessionReportNotLocked(current.workSessionId, 'be requested');
    try {
      await this.jobPartRepository.update(
        { id },
        {
          status: 'requested',
          requestedAt: new Date(),
          ...(dto.quantityRequested !== undefined ? { quantityRequested: dto.quantityRequested.toString() } : {}),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  // Delta-based: adds dto.quantity to whatever's already issued. Supports
  // both the first issuance (requested -> issued) and a later top-up
  // (issued -> issued, a same-status update the trigger always allows) with
  // the same call -- the DB's chk_job_parts_issued_within_requested is what
  // actually caps the running total, not this method.
  //
  // [Phase 2 — QOH foundation] Was previously read-then-write (read
  // current.quantityIssued, compute a new absolute value, write it back) --
  // a real lost-update race: two concurrent issue() calls against the same
  // row could both read the same starting value and one delta would be
  // silently dropped. Now a single atomic `quantity_issued = quantity_issued
  // + :delta` UPDATE, which Postgres serializes per-row regardless of
  // concurrent callers -- no read-modify-write window at all.
  //
  // [Phase 3 — actor resolution] actorUserId is resolved by the controller
  // from the authenticated caller, never trusted from the request body
  // (IssueJobPartDto.issuedBy is still accepted on the wire for backward
  // compatibility with the current frontend payload shape, but is ignored
  // here -- closes the trust gap without requiring a frontend change).
  //
  // [v64 — Job Parts Stock Integration] For a catalog-linked Job Part
  // (itemId set), a warehouse is now mandatory: either already recorded on
  // this line (a top-up issuance -- must match, never silently switched)
  // or supplied on this call (the first issuance). Warehouse existence/
  // active-status and stock availability are both validated BEFORE the
  // job_parts UPDATE runs, inside the SAME transaction and under the SAME
  // row lock (assertSufficientStockLocked) the UPDATE's trigger cascade
  // will itself touch -- see that method's own comment for why this is
  // what actually makes concurrent Issue calls safe, not just the atomic
  // `+ :delta` UPDATE alone. A custom (non-catalog) Job Part skips all of
  // this: operations.job_parts_stock_movement() already never inserts a
  // ledger row when item_id is NULL, so a warehouse there would do
  // nothing and isn't required.
  async issue(id: string, dto: IssueJobPartDto, actorUserId: string): Promise<JobPart> {
    const current = await this.getOrThrow(id);
    await this.assertWorkOrderNotCompleted(current.workOrderId, 'accept a new issuance');
    await this.assertSessionReportNotLocked(current.workSessionId, 'be issued');

    // [Stock Reservations] warehouseId can now be set as early as create()/
    // update() (an advance reservation "plan"), not only at Issue time --
    // so current.warehouseId being non-null no longer by itself means "this
    // was already issued." Whether a mismatch is a real top-up conflict
    // (must reject) or just the issuer overriding a stale plan on the
    // FIRST real issuance (must allow) now turns on quantityIssued, the
    // actual signal for "stock has already physically moved against this
    // line" -- not on whether a warehouse happens to be recorded.
    const alreadyIssued = Number(current.quantityIssued) > 0;
    let warehouseId: string | null = current.warehouseId;
    if (current.itemId) {
      if (alreadyIssued && current.warehouseId && dto.warehouseId && dto.warehouseId !== current.warehouseId) {
        throw new BadRequestException(
          `This Job Part was already issued from warehouse ${current.warehouseId}; a top-up issuance must use the same warehouse.`,
        );
      }
      // This call's explicit choice wins over a merely-planned warehouse
      // (falls back to the plan only if this call didn't specify one).
      warehouseId = dto.warehouseId ?? current.warehouseId ?? null;
      if (!warehouseId) {
        throw new BadRequestException('warehouseId is required to issue a catalog-linked Job Part');
      }
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        if (current.itemId && warehouseId) {
          await this.assertWarehouseActive(manager, warehouseId);
          await this.assertSufficientStockLocked(manager, current.itemId, warehouseId, dto.quantity);
        }
        await manager
          .createQueryBuilder()
          .update(JobPart)
          .set({
            status: 'issued',
            quantityIssued: () => 'quantity_issued + :delta',
            issuedAt: () => 'COALESCE(issued_at, now())',
            issuedBy: actorUserId,
            ...(warehouseId ? { warehouseId } : {}),
          })
          .where('id = :id', { id })
          .setParameter('delta', dto.quantity)
          .execute();
      });
    } catch (err) {
      rethrowDbError(err);
    }
    // [Stock Reservations] Outside the transaction above on purpose -- see
    // consumeReservationsForJobPart's own comment. Runs on every issue()
    // call (not just the first); it's a no-op once nothing is left in the
    // join table, which is the common case for a top-up.
    await this.consumeReservationsForJobPart(id);
    return this.getOrThrow(id);
  }

  // [Job Parts / Work-Order-Centric Usage, v31] "Technician A uses 2,
  // Technician B uses 3, Technician C uses 1... the Work Order should show
  // Used = 6" -- rather than updating job_parts.quantity_used directly,
  // this now INSERTS a row into operations.job_part_usages, attributed to
  // dto.teamMemberId. A DB trigger (operations.job_part_usages_after_insert)
  // rolls that row into the SAME job_parts.quantity_used column (and
  // status/used_at) this method used to write directly -- so multiple
  // technicians calling use() against the SAME shared job_parts id
  // (exactly the intended "all see the same Job Parts list" flow) still
  // correctly sums into one total, still goes through the exact same
  // chk_job_parts_used_returned_within_issued/status-transition
  // enforcement as before, and total_cost/the Work Order summary still
  // update automatically -- nothing downstream of quantity_used needed to
  // change.
  // [Phase 3 — actor resolution] actorTeamMemberId/createdBy are resolved by
  // the controller from the authenticated caller (never trusted from
  // dto.teamMemberId/dto.createdBy, which are still accepted on the wire
  // for backward compatibility but ignored here) -- the per-technician
  // attribution this method exists to preserve is only meaningful if it's
  // actually the caller's own identity, not whatever the client claims.
  async use(id: string, dto: UseJobPartDto, actorTeamMemberId: string, createdBy: string): Promise<JobPart> {
    const current = await this.getOrThrow(id);
    await this.assertWorkOrderNotCompleted(current.workOrderId, 'record additional usage');
    await this.assertSessionReportNotLocked(current.workSessionId, 'have additional usage recorded');
    try {
      const usage = this.jobPartUsageRepository.create({
        jobPartId: id,
        teamMemberId: actorTeamMemberId,
        quantity: dto.quantity.toString(),
        notes: dto.notes ?? null,
        occurredAt: new Date(),
        createdBy,
      });
      await this.jobPartUsageRepository.save(usage);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  // [Phase 2 — QOH foundation] Same atomic-increment fix as issue() -- see
  // that method's comment for the full race-condition reasoning. No stock-
  // availability lock is needed here (a return only ever adds stock back,
  // never removes it, so there's no "insufficient stock" race to guard
  // against) -- chk_job_parts_used_returned_within_issued (unchanged, DB-
  // enforced) is still what caps how much can be returned.
  // [Phase 3 — actor resolution] actorUserId resolved by the controller,
  // same as issue().
  //
  // [v64 — Job Parts Stock Integration] For a catalog-linked Job Part,
  // reuses the warehouse it was issued from automatically -- never asks
  // the caller to pick a different one (see the entity's own comment for
  // why). Only a legacy row with no recorded warehouse (issued before
  // this column existed) requires the caller to supply one; that supplied
  // value is validated active and then recorded onto the row for good,
  // exactly the same as a first issuance would.
  async return(id: string, dto: ReturnJobPartDto, actorUserId: string): Promise<JobPart> {
    const current = await this.getOrThrow(id);
    await this.assertSessionReportNotLocked(current.workSessionId, 'be returned');

    let warehouseId: string | null = current.warehouseId;
    if (current.itemId) {
      if (current.warehouseId) {
        if (dto.warehouseId && dto.warehouseId !== current.warehouseId) {
          throw new BadRequestException(
            `This Job Part was issued from warehouse ${current.warehouseId}; stock must be returned to the same warehouse.`,
          );
        }
      } else {
        if (!dto.warehouseId) {
          throw new BadRequestException(
            'This Job Part has no recorded warehouse (legacy data from before warehouse tracking) -- warehouseId is required to return stock.',
          );
        }
        await this.assertWarehouseActive(this.dataSource, dto.warehouseId);
        warehouseId = dto.warehouseId;
      }
    }

    try {
      await this.jobPartRepository
        .createQueryBuilder()
        .update(JobPart)
        .set({
          status: 'returned',
          quantityReturned: () => 'quantity_returned + :delta',
          returnedAt: () => 'COALESCE(returned_at, now())',
          issuedBy: actorUserId,
          ...(warehouseId && !current.warehouseId ? { warehouseId } : {}),
        })
        .where('id = :id', { id })
        .setParameter('delta', dto.quantity)
        .execute();
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async cancel(id: string): Promise<JobPart> {
    const current = await this.getOrThrow(id);
    await this.assertSessionReportNotLocked(current.workSessionId, 'be cancelled');
    try {
      await this.jobPartRepository.update({ id }, { status: 'cancelled' });
    } catch (err) {
      rethrowDbError(err);
    }
    // [Stock Reservations] "Release when a job_part that had reservations
    // is deleted/cancelled before ever being issued." A job_part can only
    // reach cancel() from planned/requested (the DB's status-transition
    // trigger enforces this), so anything still linked here was never
    // consumed.
    await this.releaseReservationsForJobPart(id);
    return this.getOrThrow(id);
  }

  // operations.protect_job_part_delete (BEFORE DELETE trigger, DATABASE_V2.md
  // §11/§18) is the actual authority here: it rejects deleting an
  // issued/used/returned row outright (would orphan the stock_movements rows
  // referencing it) and allows planned/requested/cancelled rows through.
  // This method doesn't duplicate that check -- it just deletes and lets
  // rethrowDbError turn the trigger's RAISE EXCEPTION into a 400, per §20.1.
  async remove(id: string): Promise<void> {
    await this.getOrThrow(id);
    // [Stock Reservations] Must run BEFORE the delete below: operations.
    // job_part_stock_reservations.job_part_id is ON DELETE CASCADE, so once
    // the job_parts row is gone the join rows disappear with it whether or
    // not release actually succeeded. protect_job_part_delete (the trigger
    // that guards this whole method) only ever lets a planned/requested/
    // cancelled row through, so anything still linked here was never
    // consumed either. Note: unlike cancel(), a release failure here
    // leaves no local breadcrumb once the delete below cascades the join
    // row away -- see PROGRESS_LOG.md for why that's an accepted gap.
    await this.releaseReservationsForJobPart(id);
    try {
      await this.jobPartRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
