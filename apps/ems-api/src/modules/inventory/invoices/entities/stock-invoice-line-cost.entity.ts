import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to stock_invoices.invoice_line_costs (1796210000000-
// StockInvoiceLineCosts.ts). Written only by the database trigger on
// invoices approval (stock_invoices.invoices_before_update()) -- never
// inserted or updated by the application; exposed read-only through
// GET /inventory/invoices/:id once the invoice is approved.
@Entity({ name: 'invoice_line_costs', schema: 'stock_invoices' })
export class StockInvoiceLineCost {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'invoice_line_id', type: 'uuid' })
  invoiceLineId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2 })
  unitCost: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
