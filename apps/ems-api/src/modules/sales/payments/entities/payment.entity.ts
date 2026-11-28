import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to sales.payments in database/schema.sql. Append-only: no updated_at
// column, and trg_sales_payments_append_only (BEFORE UPDATE/DELETE) rejects
// any mutation outright -- a wrong entry is corrected with a reversal row
// (reverses_payment_id set, amount = -original), never edited. Amount
// convention: an original payment carries its natural positive amount; a
// reversal carries the negative of what it corrects, so SUM(amount) for an
// invoice is always the authoritative "amount paid" fact (DATABASE_V3.md
// §29) -- invoices.status is never that record.
@Entity({ name: 'payments', schema: 'sales' })
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'invoice_id', type: 'uuid' })
  invoiceId: string;

  @Column({ name: 'amount', type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ name: 'payment_date', type: 'date' })
  paymentDate: string;

  @Column({ name: 'method', type: 'text', nullable: true })
  method: string | null;

  @Column({ name: 'reference', type: 'text', nullable: true })
  reference: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'reverses_payment_id', type: 'uuid', nullable: true })
  reversesPaymentId: string | null;

  @Column({ name: 'journal_entry_id', type: 'uuid', nullable: true })
  journalEntryId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
