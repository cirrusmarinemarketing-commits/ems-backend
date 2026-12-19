import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to stock_invoices.invoice_lines (1796209000000-StockInvoicesSchema.ts).
// stockCode/description/unitName are snapshots filled by the service from
// inventory.items (+ inventory.units for unitName) at line-create time;
// originalPrice is that same snapshot's unit_price, unitPrice is the
// (possibly user-edited) selling price. lineGross/lineDiscountAmount/
// lineNet are GENERATED ALWAYS STORED columns -- read-only here.
@Entity({ name: 'invoice_lines', schema: 'stock_invoices' })
export class StockInvoiceLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId: string;

  @Column({ name: 'line_no', type: 'int' })
  lineNo: number;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId: string;

  @Column({ name: 'sale_line_id', type: 'uuid', nullable: true, insert: false, update: false })
  saleLineId: string | null;

  @Column({ name: 'stock_code', type: 'text' })
  stockCode: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'unit_name', type: 'text', nullable: true })
  unitName: string | null;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'original_price', type: 'numeric', precision: 14, scale: 2 })
  originalPrice: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 })
  unitPrice: string;

  @Column({ name: 'discount_type', type: 'varchar', nullable: true })
  discountType: string | null;

  @Column({ name: 'discount_value', type: 'numeric', precision: 14, scale: 2, nullable: true })
  discountValue: string | null;

  @Column({ name: 'line_gross', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  lineGross: string;

  @Column({ name: 'line_discount_amount', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  lineDiscountAmount: string;

  @Column({ name: 'line_net', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  lineNet: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
