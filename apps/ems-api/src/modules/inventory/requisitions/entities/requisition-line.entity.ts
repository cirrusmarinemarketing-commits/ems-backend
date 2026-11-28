import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.requisition_lines.
// unitPriceSnapshot is set at creation time from the part's current
// master price ("Snapshot the per-unit price on each line at request
// time, using the current master price"), independent of the part's
// unit_price changing later. Inserting a row here triggers FIFO stock
// reservation at the database level (trg_requisition_lines_reserve) --
// not duplicated in application code; the insert itself fails if there
// is not enough available stock.
@Entity({ name: 'requisition_lines', schema: 'inventory' })
export class RequisitionLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'requisition_id', type: 'uuid' })
  requisitionId: string;

  @Column({ name: 'part_id', type: 'uuid' })
  partId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'unit_price_snapshot', type: 'numeric', precision: 14, scale: 2 })
  unitPriceSnapshot: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
