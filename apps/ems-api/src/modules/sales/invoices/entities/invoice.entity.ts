import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to sales.invoices in database/schema.sql. client_id/client_name/
// client_email/client_address are a SNAPSHOT frozen at issue time -- an
// issued invoice must not reprice/readdress itself if the client record is
// later edited. subtotal is trigger-maintained from invoice_lines;
// discount_amount/tax_amount/total are GENERATED ALWAYS STORED columns
// (gross subtotal -> discount -> taxable subtotal -> + tax -> total,
// DATABASE_V3.md §29) -- none of the four are settable through this app.
// status is partially trigger-maintained: sales.sync_invoice_status_from_payments
// promotes sent/partially_paid -> paid purely from SUM(sales.payments.amount)
// once status is already sent/partially_paid/overdue/paid (see payments
// module) -- 'overdue' itself is calendar-driven and deliberately never
// trigger-assigned, matching the query-time-only precedent elsewhere in this
// platform.
@Entity({ name: 'invoices', schema: 'sales' })
export class Invoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'number', type: 'text' })
  number: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'client_name', type: 'text' })
  clientName: string;

  @Column({ name: 'client_email', type: 'text', nullable: true })
  clientEmail: string | null;

  @Column({ name: 'client_address', type: 'text', nullable: true })
  clientAddress: string | null;

  @Column({ name: 'issue_date', type: 'date' })
  issueDate: string;

  @Column({ name: 'due_date', type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ name: 'subtotal', type: 'numeric', precision: 14, scale: 2 })
  subtotal: string;

  @Column({ name: 'discount_type', type: 'varchar', nullable: true })
  discountType: string | null;

  @Column({ name: 'discount_value', type: 'numeric', precision: 14, scale: 2, nullable: true })
  discountValue: string | null;

  @Column({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, nullable: true })
  taxRate: string | null;

  @Column({ name: 'discount_amount', type: 'numeric', precision: 14, scale: 2 })
  discountAmount: string;

  @Column({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2 })
  taxAmount: string;

  @Column({ name: 'total', type: 'numeric', precision: 14, scale: 2 })
  total: string;

  @Column({ name: 'currency', type: 'char', length: 3 })
  currency: string;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'recurring_template_id', type: 'uuid', nullable: true })
  recurringTemplateId: string | null;

  @Column({ name: 'scheduled_job_id', type: 'uuid', nullable: true })
  scheduledJobId: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
