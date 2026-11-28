import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.lot_lines -- "One lot
// can contain many parts (many lines)." sellingPriceSnapshot is the
// "selling price per unit at the time of receiving (historical record)"
// -- never changes after insert, independent of inventory.items.unit_price
// (the live master price) changing later. Inserting a row here triggers
// an immediate stock_ledger 'receipt' row at the database level
// (trg_lot_lines_post_ledger) -- not duplicated in application code.
@Entity({ name: 'lot_lines', schema: 'inventory' })
export class LotLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ name: 'part_id', type: 'uuid' })
  partId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'cost_per_unit', type: 'numeric', precision: 14, scale: 2 })
  costPerUnit: string;

  @Column({ name: 'selling_price_snapshot', type: 'numeric', precision: 14, scale: 2 })
  sellingPriceSnapshot: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
