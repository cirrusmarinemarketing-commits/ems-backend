import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to stock_invoices.invoice_rejections (1796211000000-
// StockInvoicesFormAlignment.ts), the append-only reject log claude_prompt.txt
// 1(f) asks for. The application writes one row here (InvoicesService.reject())
// in the same transaction as the invoices.status UPDATE back to 'draft'.
// UPDATE/DELETE are blocked by a database trigger -- not re-enforced here.
@Entity({ name: 'invoice_rejections', schema: 'stock_invoices' })
export class StockInvoiceRejection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId: string;

  @Column({ name: 'remark', type: 'text' })
  remark: string;

  @Column({ name: 'rejected_by', type: 'uuid' })
  rejectedBy: string;

  @CreateDateColumn({ name: 'rejected_at', type: 'timestamptz' })
  rejectedAt: Date;
}
