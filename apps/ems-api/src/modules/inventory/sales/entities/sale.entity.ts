import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { RequisitionStatus } from '../../requisitions/entities/requisition.entity';

// Re-exported under this entity's own name for readability at call
// sites (sales.service.ts etc.) -- same underlying enum/DB type as
// Requisition/Return, not a second definition.
export const SaleStatus = RequisitionStatus;
export type SaleStatus = RequisitionStatus;

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: maps to the Round 1 inventory.sales. Same
// request_status enum as Requisition/Return. customerName/vesselName are
// exactly what the Round 1 schema already stores -- vesselName nullable
// (the "customer has no vessel" default is a frontend concern, out of
// scope here; a null/omitted value at the API level already means
// exactly that).
@Entity({ name: 'sales', schema: 'inventory' })
export class Sale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  // claude_prompt.txt ("Round 7"), Task 7: not a @Column, see
  // requisition.entity.ts's requestedByName for the same convention.
  createdByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as createdByName above.
  createdByNickname: string | null;

  @Column({ name: 'customer_name', type: 'text' })
  customerName: string;

  @Column({ name: 'vessel_name', type: 'text', nullable: true })
  vesselName: string | null;

  @Column({
    type: 'enum',
    enum: RequisitionStatus,
    enumName: 'request_status',
  })
  status: RequisitionStatus;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  reviewedByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as reviewedByName above.
  reviewedByNickname: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'evidence_image_path', type: 'text', nullable: true })
  evidenceImagePath: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
  // Implementation (Phase 1)"): maps to
  // 1796186000000-InventoryDocumentFieldsV232. note is a separate
  // column from vesselName (above) -- deliberately independent, per
  // that task's own explicit requirement not to map note to vesselName.
  @Column({ name: 'customer_phone', type: 'text', nullable: true })
  customerPhone: string | null;

  @Column({ name: 'customer_tax_id', type: 'text', nullable: true })
  customerTaxId: string | null;

  @Column({ name: 'customer_address', type: 'text', nullable: true })
  customerAddress: string | null;

  @Column({ name: 'payment_method', type: 'text', nullable: true })
  paymentMethod: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string | null;

  // Invoice data (migration 1796213000000); invoice_no is set by a database trigger, never written here.
  @Column({ name: 'company_id', type: 'uuid', nullable: true })
  companyId: string | null;

  @Column({ name: 'invoice_no', type: 'text', nullable: true, insert: false, update: false })
  invoiceNo: string | null;

  @Column({ name: 'credit_days', type: 'int', default: 0 })
  creditDays: number;

  @Column({ name: 'discount_percent', type: 'numeric', precision: 5, scale: 2, nullable: true })
  discountPercent: string | null;

  // Payment due date and time (migration 1796214000000); NULL on sales made before it existed.
  @Column({ name: 'due_at', type: 'timestamptz', nullable: true })
  dueAt: Date | null;

  // Read-only values attached by SalesService from v_sale_totals / sale_deliveries / sale_rejections, not columns.
  totals?: SaleTotals;
  // Bangkok calendar date of dueAt (or created_at + credit_days for old sales).
  dueDate?: string | null;
  deliveredAt?: Date | null;
  deliveredBy?: string | null;
  rejections?: { id: string; remark: string; rejectedBy: string; rejectedAt: Date }[];
  // Deposit / installment summary from inventory.sale_payments (see sale-payments.service.ts).
  paymentStatus?: 'unpaid' | 'partially_paid' | 'paid';
  paidTotal?: string;
  balanceDue?: string;
  paymentCount?: number;
}

export type SaleTotals = {
  linesSubtotal: string;
  discountAmount: string;
  netTotal: string;
  cardFeeAmount: string;
  grandTotal: string;
};
