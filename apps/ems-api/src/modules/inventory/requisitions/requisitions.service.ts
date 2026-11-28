import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Requisition, RequisitionStatus } from './entities/requisition.entity';
import { RequisitionLine } from './entities/requisition-line.entity';
import { CreateRequisitionDto } from './dto/create-requisition.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { attachUserNames } from '../../../common/attach-user-name.util';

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
        const requisitionsRepo = manager.getRepository(Requisition);
        const linesRepo = manager.getRepository(RequisitionLine);

        const requisition = await requisitionsRepo.save(
          requisitionsRepo.create({
            requestedBy,
            status: RequisitionStatus.PENDING,
            evidenceImagePath: dto.evidenceImagePath ?? null,
          }),
        );

        const lines: RequisitionLine[] = [];
        for (const lineDto of dto.lines) {
          const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
          if (!part) throw new NotFoundException(`Part ${lineDto.partId} not found`);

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
    await attachUserNames(manager, requisitions, (r) => r.requestedBy, (r, name) => (r.requestedByName = name));
    await attachUserNames(manager, requisitions, (r) => r.reviewedBy, (r, name) => (r.reviewedByName = name));
    return requisitions;
  }

  async findAll(): Promise<Requisition[]> {
    await this.requestExpiryService.expireStaleRequests();
    const requisitions = await this.dataSource.getRepository(Requisition).find({ order: { createdAt: 'DESC' } });
    return this.attachNames(requisitions);
  }

  async findOne(id: string): Promise<Requisition & { lines: RequisitionLine[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const requisition = await this.dataSource.getRepository(Requisition).findOne({ where: { id } });
    if (!requisition) throw new NotFoundException(`Requisition ${id} not found`);
    await this.attachNames([requisition]);
    const lines = await this.dataSource.getRepository(RequisitionLine).find({ where: { requisitionId: id } });
    return { ...requisition, lines };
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
