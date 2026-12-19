import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// claude_prompt.txt ("Align stock_invoices with the stock-system form...").
// Maps to stock_invoices.invoices (1796209000000-StockInvoicesSchema.ts,
// 1796210000000-StockInvoiceLineCosts.ts, 1796211000000-
// StockInvoicesFormAlignment.ts). Named StockInvoice, not Invoice -- a
// TypeORM entity class literally named `Invoice` already exists at
// ../../../sales/invoices/entities/invoice.entity.ts, mapping to the
// unrelated sales.invoices table; reusing that name here would collide.
//
// status/paymentMethod are real TypeORM enum columns (matching Sale.status's
// own { type: 'enum', enum, enumName } precedent for an enum that this
// table's own schema owns). discountType is plain varchar/nullable instead
// of a real enum mapping -- sales.discount_type is a CROSS-schema enum
// (owned by `sales`, referenced from `stock_invoices`); the one existing
// precedent for mapping that exact enum column anywhere in this codebase
// (sales/invoices/entities/invoice.entity.ts's own discountType) already
// uses plain varchar, so this entity follows that precedent rather than
// inventing a new one.
//
// invoiceNo, the three GENERATED ALWAYS STORED columns (discountAmount,
// netTotal, cardFeeAmount, grandTotal), and the trigger-maintained running
// totals (linesSubtotal, linesDiscountTotal) are all { insert: false,
// update: false } -- never written by the application, only read back.
export enum StockInvoiceStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

export enum StockInvoicePaymentMethod {
  CASH = 'cash',
  TRANSFER = 'transfer',
  CREDIT_CARD = 'credit_card',
}

@Entity({ name: 'invoices', schema: 'stock_invoices' })
export class StockInvoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'invoice_no', type: 'text', insert: false, update: false })
  invoiceNo: string;

  @Column({ name: 'status', type: 'enum', enum: StockInvoiceStatus, enumName: 'invoice_status' })
  status: StockInvoiceStatus;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'customer_first_name', type: 'text' })
  customerFirstName: string;

  @Column({ name: 'customer_last_name', type: 'text', nullable: true })
  customerLastName: string | null;

  @Column({ name: 'customer_address', type: 'text', nullable: true })
  customerAddress: string | null;

  @Column({ name: 'customer_tax_id', type: 'text', nullable: true })
  customerTaxId: string | null;

  // claude_prompt.txt, 1(a): new nullable column, no existing-data concern
  // (stock_invoices.invoices had 0 rows when the migration was written).
  @Column({ name: 'customer_phone', type: 'text', nullable: true })
  customerPhone: string | null;

  @Column({ name: 'vessel_id', type: 'uuid', nullable: true })
  vesselId: string | null;

  @Column({ name: 'vessel_name', type: 'text', nullable: true })
  vesselName: string | null;

  @Column({ name: 'issued_by', type: 'uuid' })
  issuedBy: string;

  issuedByName: string | null;
  issuedByNickname: string | null;

  @Column({ name: 'sale_id', type: 'uuid', nullable: true })
  saleId: string | null;

  @Column({ name: 'due_at', type: 'timestamptz' })
  dueAt: Date;

  // claude_prompt.txt, 1(b): credit term in days; 0 = pay immediately.
  // due_at itself is unchanged -- the service computes it from this value.
  @Column({ name: 'credit_days', type: 'int' })
  creditDays: number;

  @Column({ name: 'payment_method', type: 'enum', enum: StockInvoicePaymentMethod, enumName: 'payment_method' })
  paymentMethod: StockInvoicePaymentMethod;

  @Column({ name: 'discount_type', type: 'varchar', nullable: true })
  discountType: string | null;

  @Column({ name: 'discount_value', type: 'numeric', precision: 14, scale: 2, nullable: true })
  discountValue: string | null;

  @Column({ name: 'lines_subtotal', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  linesSubtotal: string;

  @Column({ name: 'lines_discount_total', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  linesDiscountTotal: string;

  @Column({ name: 'discount_amount', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  discountAmount: string;

  @Column({ name: 'net_total', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  netTotal: string;

  // claude_prompt.txt, 1(c): 3% of net_total when payment_method =
  // 'credit_card', else 0, rounded to 2 decimals; grand_total = net_total +
  // card_fee_amount. Both GENERATED ALWAYS STORED (see the migration for
  // the exact expressions) -- read-only here.
  @Column({ name: 'card_fee_amount', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  cardFeeAmount: string;

  @Column({ name: 'grand_total', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  grandTotal: string;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  reviewedByName: string | null;
  reviewedByNickname: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
