import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.stock_reservations
// (1788538000000-InventoryRedesignRequests) -- a different table from the
// one this entity previously mapped to (that one had itemId/warehouseId/
// a 'work_order' reference type, for job-parts' own reservation workflow;
// the new one only has two source types, requisition and sale -- see
// inventory_new.md for what this means for job-parts).
//
// Lifecycle is now fully automatic at the database level: FIFO-picked and
// inserted by inventory.fifo_reserve() when a requisition_line/sale_line
// is created, flipped to 'consumed'/'released' by the requisition/sale
// approval triggers. No create/release/consume endpoint exists any more
// -- this module is read-only.
export enum StockReservationSourceType {
  REQUISITION = 'requisition',
  SALE = 'sale',
}

export enum StockReservationStatus {
  ACTIVE = 'active',
  RELEASED = 'released',
  CONSUMED = 'consumed',
}

@Entity({ schema: 'inventory', name: 'stock_reservations' })
export class StockReservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    name: 'source_type',
    type: 'enum',
    enum: StockReservationSourceType,
    enumName: 'reservation_source_type',
  })
  sourceType: StockReservationSourceType;

  @Column({ name: 'source_line_id', type: 'uuid' })
  sourceLineId: string;

  @Column({ name: 'part_id', type: 'uuid' })
  partId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: StockReservationStatus,
    enumName: 'reservation_status',
  })
  status: StockReservationStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
