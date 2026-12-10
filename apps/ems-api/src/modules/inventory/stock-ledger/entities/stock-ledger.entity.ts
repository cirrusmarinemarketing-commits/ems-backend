import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.stock_ledger
// (1788537000000-InventoryRedesignStockLedger) -- insert-only, enforced at
// the database level by that migration's own trigger, not here. No
// warehouse_id/location_id (single-location design); lot_id is always
// present (every movement this design produces -- receipt, requisition,
// return, sale -- always has a specific lot behind it, picked by FIFO at
// request time). Replaces the old StockMovement entity (stock-movements
// module, removed -- its table no longer exists).
export enum LedgerMovementType {
  RECEIPT = 'receipt',
  REQUISITION = 'requisition',
  RETURN = 'return',
  SALE = 'sale',
}

export enum LedgerSourceType {
  LOT = 'lot',
  REQUISITION = 'requisition',
  RETURN = 'return',
  SALE = 'sale',
}

@Entity({ name: 'stock_ledger', schema: 'inventory' })
export class StockLedger {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'part_id', type: 'uuid' })
  partId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({
    name: 'movement_type',
    type: 'enum',
    enum: LedgerMovementType,
    enumName: 'ledger_movement_type',
  })
  movementType: LedgerMovementType;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({
    name: 'source_document_type',
    type: 'enum',
    enum: LedgerSourceType,
    enumName: 'ledger_source_type',
  })
  sourceDocumentType: LedgerSourceType;

  @Column({ name: 'source_document_id', type: 'uuid' })
  sourceDocumentId: string;

  @Column({ name: 'source_document_line_id', type: 'uuid' })
  sourceDocumentLineId: string;

  @Column({ name: 'actor', type: 'uuid' })
  actor: string;

  // claude_prompt.txt ("Issue 5 -- Requisition Line Unit Cost Snapshot,
  // Phase 2: Implementation"): maps to
  // 1796198000000-RequisitionIssueCostSnapshot's new, nullable column.
  // Populated only for 'requisition' movement rows, only going forward,
  // by inventory.requisitions_on_status_change() at the exact moment it
  // turns an active reservation into this row -- the Lot's
  // `cost_per_unit` at that instant, frozen. NULL on every row created
  // before this migration (Approved Business Decision 7: never
  // backfilled) and on every other movement_type this column does not
  // apply to.
  @Column({ name: 'cost_per_unit_snapshot', type: 'numeric', precision: 14, scale: 2, nullable: true })
  costPerUnitSnapshot: string | null;

  // claude_prompt.txt ("Round 8"), Task 1: not a @Column -- never
  // persisted, only ever filled in by StockLedgerService after a find,
  // via attachUserNames() (same convention requisition.entity.ts's own
  // requestedByName already uses).
  actorName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as actorName above.
  actorNickname: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
