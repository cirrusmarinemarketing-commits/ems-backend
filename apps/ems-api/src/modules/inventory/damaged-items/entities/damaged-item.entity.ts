import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 2.2: maps to
// 1796187000000-ReturnConditionAndDamagedItems. One row per
// return_line that was returned in 'damaged' condition -- created by
// the inventory.returns_on_status_change() database trigger at return
// approval time, never by application code directly (see
// DamagedItemsService, which only ever UPDATEs an existing row's
// status, through markGood()/deactivate()).
//
// This is a deliberately distinct concept from inventory.items.is_active
// (the master part-type-level activation flag, pre-existing from
// 1796183000000-InventoryItemActivationAndReorderPoint): a damaged_items
// row tracks ONE specific returned quantity's own lifecycle
// (damaged -> good | deactivated), never the whole part type -- a part
// can have 97 good units in stock and 3 units tracked here as damaged
// at the same time. Conflating the two would have been wrong (see this
// migration's own top comment).
export enum DamagedItemStatus {
  DAMAGED = 'damaged',
  GOOD = 'good',
  DEACTIVATED = 'deactivated',
}

@Entity({ name: 'damaged_items', schema: 'inventory' })
export class DamagedItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'return_line_id', type: 'uuid' })
  returnLineId: string;

  @Column({ name: 'part_id', type: 'uuid' })
  partId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'remark', type: 'text' })
  remark: string;

  @Column({
    type: 'enum',
    enum: DamagedItemStatus,
    enumName: 'damaged_item_status',
  })
  status: DamagedItemStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  // Not a @Column -- never persisted, only ever filled in by
  // DamagedItemsService after a find, via attachUserNames() (same
  // convention requisition.entity.ts's own requestedByName already
  // uses).
  createdByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as createdByName above.
  createdByNickname: string | null;
}
