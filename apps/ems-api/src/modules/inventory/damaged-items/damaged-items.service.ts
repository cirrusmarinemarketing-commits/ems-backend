import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { ReturnLine } from '../returns/entities/return-line.entity';
import { LedgerMovementType, LedgerSourceType, StockLedger } from '../stock-ledger/entities/stock-ledger.entity';
import { attachUserNames } from '../../../common/attach-user-name.util';
import { rethrowDbError } from '../../../common/db-error.util';
import { DamagedItem, DamagedItemStatus } from './entities/damaged-item.entity';
import { DamagedItemStatusHistory } from './entities/damaged-item-status-history.entity';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 2.2: a damaged_items row is only ever
// CREATED by the database trigger (inventory.returns_on_status_change,
// see 1796187000000-ReturnConditionAndDamagedItems) at return-approval
// time -- there is deliberately no create()/createDamagedItem() method
// here. This service only ever transitions an EXISTING row's own
// status, through the two actions Part 2.2 asks for by name: "change a
// damaged item's condition to good" (markGood) and "deactivate a
// damaged item" (deactivate). Both require the row to currently be
// 'damaged' -- there is no good->deactivated or deactivated->anything
// transition, by design (see each method's own comment for why).
@Injectable()
export class DamagedItemsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private async attachNames(items: DamagedItem[]): Promise<DamagedItem[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(
      manager, items, (d) => d.createdBy,
      (d, name) => (d.createdByName = name),
      (d, nickname) => (d.createdByNickname = nickname),
    );
    return items;
  }

  private async attachHistoryNames(history: DamagedItemStatusHistory[]): Promise<DamagedItemStatusHistory[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(
      manager, history, (h) => h.changedBy,
      (h, name) => (h.changedByName = name),
      (h, nickname) => (h.changedByNickname = nickname),
    );
    return history;
  }

  async findAll(): Promise<DamagedItem[]> {
    const items = await this.dataSource.getRepository(DamagedItem).find({ order: { createdAt: 'DESC' } });
    return this.attachNames(items);
  }

  async findOne(id: string): Promise<DamagedItem & { history: DamagedItemStatusHistory[] }> {
    const item = await this.dataSource.getRepository(DamagedItem).findOne({ where: { id } });
    if (!item) throw new NotFoundException(`Damaged item ${id} not found`);
    await this.attachNames([item]);
    const history = await this.dataSource
      .getRepository(DamagedItemStatusHistory)
      .find({ where: { damagedItemId: id }, order: { changedAt: 'ASC' } });
    await this.attachHistoryNames(history);
    return { ...item, history };
  }

  // claude_prompt.txt (Part 2.2, item 3): "Authorized users must be able
  // to change a damaged item's condition to good when it is confirmed
  // usable again" -- which, per Part 2.3's "only eligible good returned
  // quantities increase available stock," also means actually posting
  // the stock_ledger credit this quantity never received at return-
  // approval time (the trigger withheld it specifically because the
  // condition was 'damaged', not 'good'). Done here, transactionally,
  // with a row lock (`FOR UPDATE`) so two concurrent markGood() calls on
  // the same row cannot both pass the status check and both post a
  // credit -- "stock cannot be credited twice" (Part 2.3).
  async markGood(id: string, actorUserId: string): Promise<DamagedItem> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(DamagedItem);
        const item = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!item) throw new NotFoundException(`Damaged item ${id} not found`);
        if (item.status !== DamagedItemStatus.DAMAGED) {
          throw new BadRequestException(
            `Only a damaged item can be marked good (current status: ${item.status})`,
            { errorCode: 'DAMAGED_ITEM_NOT_DAMAGED' },
          );
        }

        // claude_prompt.txt (Part 2.3): the same deactivated-part
        // restriction the trigger enforces for an ordinary 'good'
        // return (see 1796187000000's own top comment) applies here
        // too, for the same reason -- a deactivated part's stock must
        // never become available, regardless of which code path would
        // otherwise credit it. Unlike the trigger (which silently
        // withholds the credit for one line among a whole batch of
        // return lines being approved together), this is a single,
        // deliberate, explicit action on one record -- failing loudly
        // with a clear reason is more useful here than silently
        // "succeeding" at a status change that produces no actual stock
        // effect the caller asked for.
        const part = await manager.getRepository(InventoryItem).findOne({ where: { id: item.partId } });
        if (!part) throw new NotFoundException(`Part ${item.partId} not found`);
        if (!part.isActive) {
          throw new BadRequestException(
            `Cannot restore this damaged item to available stock: part ${item.partId} is currently deactivated`,
            { errorCode: 'DAMAGED_ITEM_PART_INACTIVE' },
          );
        }

        const returnLine = await manager.getRepository(ReturnLine).findOne({ where: { id: item.returnLineId } });
        if (!returnLine) throw new NotFoundException(`Return line ${item.returnLineId} not found`);

        const ledgerRepo = manager.getRepository(StockLedger);
        await ledgerRepo.save(
          ledgerRepo.create({
            partId: item.partId,
            lotId: item.lotId,
            movementType: LedgerMovementType.RETURN,
            quantity: item.quantity,
            sourceDocumentType: LedgerSourceType.RETURN,
            sourceDocumentId: returnLine.returnId,
            sourceDocumentLineId: item.returnLineId,
            actor: actorUserId,
          }),
        );

        item.status = DamagedItemStatus.GOOD;
        await repo.save(item);

        const historyRepo = manager.getRepository(DamagedItemStatusHistory);
        await historyRepo.save(
          historyRepo.create({
            damagedItemId: item.id,
            fromStatus: DamagedItemStatus.DAMAGED,
            toStatus: DamagedItemStatus.GOOD,
            changedBy: actorUserId,
          }),
        );

        return item;
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt (Part 2.2, item 4): "Authorized users must be able
  // to deactivate a damaged item when it is permanently unusable."
  // Never posts a stock_ledger row -- deactivation is permanent and
  // never restores stock (Part 2.3's "deactivated inventory cannot be
  // restored to available stock"), by construction: there is no code
  // path anywhere that credits a damaged_items row once its status is
  // 'deactivated'. Scoped to the 'damaged' -> 'deactivated' transition
  // only -- a row already 'good' has already been credited and is
  // indistinguishable from ordinary stock in that lot at that point;
  // "un-crediting" it would be a stock adjustment (an existing, separate
  // mechanism -- stock-adjustments module), not this feature's concern.
  async deactivate(id: string, actorUserId: string): Promise<DamagedItem> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(DamagedItem);
        const item = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!item) throw new NotFoundException(`Damaged item ${id} not found`);
        if (item.status !== DamagedItemStatus.DAMAGED) {
          throw new BadRequestException(
            `Only a damaged item can be deactivated (current status: ${item.status})`,
            { errorCode: 'DAMAGED_ITEM_NOT_DAMAGED' },
          );
        }

        item.status = DamagedItemStatus.DEACTIVATED;
        await repo.save(item);

        const historyRepo = manager.getRepository(DamagedItemStatusHistory);
        await historyRepo.save(
          historyRepo.create({
            damagedItemId: item.id,
            fromStatus: DamagedItemStatus.DAMAGED,
            toStatus: DamagedItemStatus.DEACTIVATED,
            changedBy: actorUserId,
          }),
        );

        return item;
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      rethrowDbError(error);
    }
  }
}
