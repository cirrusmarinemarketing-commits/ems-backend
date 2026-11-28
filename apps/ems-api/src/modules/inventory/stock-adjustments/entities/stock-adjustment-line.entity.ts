import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 11: Stock adjustments"), Task 1: maps to
// inventory.stock_adjustment_lines. Each line names a lot and a part in
// that lot and a quantity to remove -- unlike requisition_lines, there is
// no unit_price_snapshot column (not ordered, and not needed: an
// adjustment moves no money, only stock). Inserting a row here triggers
// a single-lot availability check and reservation at the database level
// (trg_stock_adjustment_lines_reserve) -- not duplicated in application
// code.
@Entity({ name: 'stock_adjustment_lines', schema: 'inventory' })
export class StockAdjustmentLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'adjustment_id', type: 'uuid' })
  adjustmentId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ name: 'part_id', type: 'uuid' })
  partId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
