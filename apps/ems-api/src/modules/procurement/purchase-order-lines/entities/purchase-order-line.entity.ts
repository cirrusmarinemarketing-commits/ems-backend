import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to procurement.purchase_order_lines in database/schema.sql. total is
// GENERATED ALWAYS AS (quantity * unit_price) STORED. quantity_received for
// a stock line (item_id set) is now raised only by the DB itself, when a
// purchase receipt (inventory.purchase_receipts) naming this line via
// po_line_id is completed -- procurement.guard_po_line_receiving (BEFORE
// UPDATE/DELETE) rejects any other direct write to it. Application code no
// longer changes this column at all -- see
// purchase-order-lines.service.ts's receive() method, now a permanent
// rejection pointing callers at the receipt flow instead.
@Entity({ name: 'purchase_order_lines', schema: 'procurement' })
export class PurchaseOrderLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'purchase_order_id', type: 'uuid' })
  purchaseOrderId: string;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId: string | null;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 })
  unitPrice: string;

  @Column({ name: 'total', type: 'numeric', precision: 14, scale: 2 })
  total: string;

  @Column({ name: 'quantity_received', type: 'numeric', precision: 12, scale: 3 })
  quantityReceived: string;
}
