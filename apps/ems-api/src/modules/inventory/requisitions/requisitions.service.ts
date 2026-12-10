import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Requisition, RequisitionStatus } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { CreateRequisitionDto } from './dto/create-requisition.dto';
import { UpdateRequisitionDto } from './dto/update-requisition.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { attachUserNames } from '../../../common/attach-user-name.util';
import { WorkOrder } from '../../work-orders/entities/work-order.entity';
import { computeReturnEligibility, getIssueLotAllocations, IssueLotAllocation, ReturnEligibility } from '../returns/return-eligibility.util';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten against the Round 1 schema. No draft/
// submit/issue stages -- create() reserves stock immediately (FIFO, via
// the requisition_lines insert trigger; the insert itself fails with a
// clean error if there isn't enough available stock, caught below).
// approveRequisition()/rejectRequisition() exist here as plain business
// logic (the database trigger does the real work -- expiry check, ledger
// posting, reservation release/consumption) but are deliberately not
// wired to any controller route yet: claude_prompt.txt says "Stop and
// ask me before writing the approval permission check" -- which
// permission or role gates approval is still undecided. These methods
// are ready to call once that decision is made and a route is added.
//
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: "Apply this to requisitions (already built)
// as well as returns and sales." expireStaleRequests() is now called at
// the top of createRequisition() (before the availability check),
// findAll(), and findOne().
//
// claude_prompt.txt ("Round 4: Approval routes"): approveRequisition()/
// rejectRequisition() are now wired to real routes (see
// requisitions.controller.ts) -- "the approval routes are protected only
// by the app's existing authentication... no permission check of any
// kind." Neither method's own authorization logic changed.
@Injectable()
export class RequisitionsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly requestExpiryService: RequestExpiryService,
  ) {}

  async createRequisition(dto: CreateRequisitionDto, requestedBy: string) {
    await this.requestExpiryService.expireStaleRequests();
    try {
      return await this.dataSource.transaction(async (manager) => {
        const itemsRepo = manager.getRepository(InventoryItem);
        const workOrdersRepo = manager.getRepository(WorkOrder);
        const requisitionsRepo = manager.getRepository(Requisition);
        const linesRepo = manager.getRepository(RequisitionLine);

        if (dto.workOrderId) {
          const workOrder = await workOrdersRepo.findOne({ where: { id: dto.workOrderId } });
          if (!workOrder) throw new NotFoundException(`Work Order ${dto.workOrderId} not found`);
        }

        const requisition = await requisitionsRepo.save(
          requisitionsRepo.create({
            requestedBy,
            workOrderId: dto.workOrderId ?? null,
            status: RequisitionStatus.PENDING,
            evidenceImagePath: dto.evidenceImagePath ?? null,
            // claude_prompt.txt ("v232 -- Inventory Requisition Expected
            // Return Date"): optional, same conditional-default pattern
            // as evidenceImagePath immediately above -- omitted/null
            // leaves every existing caller's behavior unchanged.
            expectedReturnDate: dto.expectedReturnDate ?? null,
            // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
            // Implementation (Phase 1)"): same conditional-default
            // pattern as expectedReturnDate immediately above --
            // omitted/null leaves every existing caller's behavior
            // unchanged. requestedBy (above) is the only identity field
            // on this entity and is never set from dto.
            borrowerName: dto.borrowerName ?? null,
            note: dto.note ?? null,
          }),
        );

        const lines: RequisitionLine[] = [];
        for (const lineDto of dto.lines) {
          const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
          if (!part) throw new NotFoundException(`Part ${lineDto.partId} not found`);
          // claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2
          // Backend Workflow Implementation"), Part 2.4: "Enforce
          // availability rules on the backend, not merely in the
          // frontend... deactivated inventory must not be allocated
          // through normal workflows." inventory.items.is_active
          // already existed (1796183000000) but was never enforced
          // anywhere in this codebase before this round -- confirmed by
          // reading this exact method before this change.
          if (!part.isActive) {
            throw new BadRequestException(`Part ${lineDto.partId} is deactivated and cannot be issued`, {
              errorCode: 'PART_INACTIVE',
            });
          }

          lines.push(
            await linesRepo.save(
              linesRepo.create({
                requisitionId: requisition.id,
                partId: lineDto.partId,
                quantity: lineDto.quantity.toString(),
                // claude_prompt.txt (Round 1): "Snapshot the per-unit
                // price on each line at request time, using the current
                // master price."
                unitPriceSnapshot: part.unitPrice,
              }),
            ),
          );
        }

        return { requisition, lines };
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("Round 7"), Task 7: "add the minimal read-only
  // change on the backend so they also return the person's name (look it
  // up from the existing users data, read-only)." requestedBy/reviewedBy
  // were raw ids with no name anywhere in the response -- attachUserNames
  // (already used elsewhere in this codebase, e.g. expense-claims) fills
  // requestedByName/reviewedByName from core.users, read-only, nothing
  // else changed.
  private async attachNames(requisitions: Requisition[]): Promise<Requisition[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(
      manager, requisitions, (r) => r.requestedBy,
      (r, name) => (r.requestedByName = name),
      (r, nickname) => (r.requestedByNickname = nickname),
    );
    await attachUserNames(
      manager, requisitions, (r) => r.reviewedBy,
      (r, name) => (r.reviewedByName = name),
      (r, nickname) => (r.reviewedByNickname = nickname),
    );
    return requisitions;
  }

  async findAll(workOrderId?: string): Promise<Requisition[]> {
    await this.requestExpiryService.expireStaleRequests();
    const requisitions = await this.dataSource.getRepository(Requisition).find({
      where: workOrderId ? { workOrderId } : {},
      order: { createdAt: 'DESC' },
    });
    return this.attachNames(requisitions);
  }

  async findByWorkOrderId(workOrderId: string): Promise<Requisition[]> {
    return this.findAll(workOrderId);
  }

  async findByWorkOrderIds(workOrderIds: string[]): Promise<Requisition[]> {
    if (workOrderIds.length === 0) return [];
    await this.requestExpiryService.expireStaleRequests();
    const requisitions = await this.dataSource.getRepository(Requisition).find({
      where: { workOrderId: In(workOrderIds) },
      order: { createdAt: 'DESC' },
    });
    return this.attachNames(requisitions);
  }

  // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
  // Implementation"), Section 5: per the audit's own recommendation
  // ("extend an existing Requisition detail response"), each line now
  // also exposes actual issued/approved-returned/pending-returned/
  // returnable quantities, return policy, physical return status, and
  // the original issue Lot allocations with their remaining allocatable
  // quantity -- the same arithmetic the Return approval trigger itself
  // uses, computed read-only here via the shared util so this detail
  // response and ReturnsService.findOne() never drift apart.
  async findOne(
    id: string,
  ): Promise<Requisition & { lines: (RequisitionLine & { returnEligibility: ReturnEligibility; issueLotAllocations: IssueLotAllocation[] })[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const requisition = await this.dataSource.getRepository(Requisition).findOne({ where: { id } });
    if (!requisition) throw new NotFoundException(`Requisition ${id} not found`);
    await this.attachNames([requisition]);
    const lines = await this.dataSource.getRepository(RequisitionLine).find({ where: { requisitionId: id } });

    const manager = this.dataSource.manager;
    const enrichedLines = await Promise.all(
      lines.map(async (line) => {
        const returnEligibility = await computeReturnEligibility(manager, line.id);
        const issueLotAllocations = await getIssueLotAllocations(manager, line.id);
        return { ...line, returnEligibility, issueLotAllocations };
      }),
    );

    return { ...requisition, lines: enrichedLines };
  }

  // claude_prompt.txt ("v232 -- Inventory Requisition Expected Return
  // Date"): the workflow had no generic update endpoint before this
  // round -- scoped narrowly to the one field this task asks to make
  // updatable, not a general-purpose edit. Allowed on a requisition of
  // any status (setting/correcting an expected return date is metadata,
  // not a lifecycle transition, and this task does not ask for a status
  // restriction here); omitting the field leaves the existing value
  // untouched, same conditional-spread convention items.service.ts's
  // own update() already uses.
  //
  // claude_prompt.txt ("v232-R1 -- Requisition PATCH Authorization
  // Audit"): confirmed this method enforced no ownership check at all --
  // requisitions.create is a flat permission bit, not scoped to "your
  // own requisitions," so any caller holding it could update any other
  // user's requisition.
  // claude_prompt.txt ("v232-R2 -- Fix Requisition PATCH Ownership
  // Authorization"): fixed here, not in the controller/guard layer --
  // ownership is a property of this specific requisition row, which only
  // becomes known after loading it, the same reasoning
  // stock-adjustments.service.ts's own assertNotSelfApproval() already
  // follows for its own creator-vs-reviewer check. Checked immediately
  // after the existence check and strictly before the conditional UPDATE
  // below, so a non-owner's request mutates nothing -- not even the
  // no-op "nothing to update" path. Applies to every role uniformly,
  // including Admin and Owner -- "do not add administrative overrides"
  // is this task's own explicit instruction, so there is deliberately no
  // bypass for any permission or role here.
  async updateRequisition(id: string, dto: UpdateRequisitionDto, userId: string): Promise<Requisition & { lines: RequisitionLine[] }> {
    const repo = this.dataSource.getRepository(Requisition);
    const existing = await repo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException(`Requisition ${id} not found`);
    if (existing.requestedBy !== userId) {
      throw new ForbiddenException('You can only update your own requisition', { errorCode: 'REQUISITION_NOT_OWNER' });
    }
    // Only one field is currently updatable through this endpoint, so an
    // entirely-omitted body (nothing to change) must skip the UPDATE
    // outright -- TypeORM's query builder rejects an empty SET clause.
    if (dto.expectedReturnDate !== undefined) {
      try {
        await repo.update({ id }, { expectedReturnDate: dto.expectedReturnDate });
      } catch (error) {
        rethrowDbError(error);
      }
    }
    return this.findOne(id);
  }

  // claude_prompt.txt ("Round 4: Approval routes"): now wired to
  // POST /inventory/requisitions/:id/approve (RequisitionsController).
  // "Run the existing expiry-on-read function before approving, as in
  // the other read paths."
  async approveRequisition(id: string, reviewedBy: string): Promise<Requisition> {
    await this.requestExpiryService.expireStaleRequests();
    const repo = this.dataSource.getRepository(Requisition);
    const requisition = await repo.findOne({ where: { id } });
    if (!requisition) throw new NotFoundException(`Requisition ${id} not found`);
    if (requisition.status !== RequisitionStatus.PENDING) {
      throw new BadRequestException('Only a pending requisition can be approved');
    }
    requisition.status = RequisitionStatus.APPROVED;
    requisition.reviewedBy = reviewedBy;
    requisition.reviewedAt = new Date();
    try {
      // inventory.requisitions_on_status_change (database trigger) does
      // the real work on this same UPDATE: rejects if now() is past
      // expires_at, posts the stock_ledger rows, flips the consumed
      // reservations -- all enforced there, not duplicated here.
      return await repo.save(requisition);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("Round 4: Approval routes"): now wired to
  // POST /inventory/requisitions/:id/reject. No expiry-flip call here --
  // only ordered "before approving," and rejecting a stale-but-still-
  // pending row is harmless either way (the trigger's reservation
  // release on 'rejected' doesn't depend on expiry having run first).
  async rejectRequisition(id: string, reviewedBy: string): Promise<Requisition> {
    const repo = this.dataSource.getRepository(Requisition);
    const requisition = await repo.findOne({ where: { id } });
    if (!requisition) throw new NotFoundException(`Requisition ${id} not found`);
    if (requisition.status !== RequisitionStatus.PENDING) {
      throw new BadRequestException('Only a pending requisition can be rejected');
    }
    requisition.status = RequisitionStatus.REJECTED;
    requisition.reviewedBy = reviewedBy;
    requisition.reviewedAt = new Date();
    try {
      // inventory.requisitions_on_status_change releases the active
      // reservations on this same UPDATE.
      return await repo.save(requisition);
    } catch (error) {
      rethrowDbError(error);
    }
  }
}
