import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to sales.recurring_invoice_templates in database/schema.sql. subtotal
// is trigger-maintained from recurring_invoice_template_lines; tax_amount/
// total are GENERATED ALWAYS STORED columns; generated_count/
// last_generated_date are trigger-maintained by
// sales.sync_recurring_template_generated_count whenever a sales.invoice
// referencing this template is inserted -- none of the five are settable
// through this app.
@Entity({ name: 'recurring_invoice_templates', schema: 'sales' })
export class RecurringInvoiceTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'client_name', type: 'text' })
  clientName: string;

  @Column({ name: 'client_email', type: 'text', nullable: true })
  clientEmail: string | null;

  @Column({ name: 'client_address', type: 'text', nullable: true })
  clientAddress: string | null;

  @Column({ name: 'frequency', type: 'varchar' })
  frequency: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate: string | null;

  @Column({ name: 'next_due_date', type: 'date' })
  nextDueDate: string;

  @Column({ name: 'due_days', type: 'int' })
  dueDays: number;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'subtotal', type: 'numeric', precision: 14, scale: 2 })
  subtotal: string;

  @Column({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, nullable: true })
  taxRate: string | null;

  @Column({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2 })
  taxAmount: string;

  @Column({ name: 'total', type: 'numeric', precision: 14, scale: 2 })
  total: string;

  @Column({ name: 'currency', type: 'char', length: 3 })
  currency: string;

  @Column({ name: 'generated_count', type: 'int' })
  generatedCount: number;

  @Column({ name: 'last_generated_date', type: 'date', nullable: true })
  lastGeneratedDate: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
