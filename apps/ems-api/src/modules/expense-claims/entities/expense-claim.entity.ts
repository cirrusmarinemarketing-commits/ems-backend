import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.expense_claims in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'expense_claims', schema: 'hr' })
export class ExpenseClaim {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'date', type: 'date' })
  date: string;

  @Column({ name: 'category', type: 'text' })
  category: string;

  @Column({ name: 'total_amount', type: 'numeric', precision: 14, scale: 2 })
  totalAmount: string;

  @Column({ name: 'currency', type: 'varchar', length: 3, nullable: true })
  currency: string | null;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'payment_method', type: 'text' })
  paymentMethod: string;

  @Column({ name: 'receipt_url', type: 'text', nullable: true })
  receiptUrl: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'submitter_id', type: 'uuid', nullable: true })
  submitterId: string | null;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // submitter_name was dropped from hr.expense_claims -- core.users.name is
  // the only copy now. Not a @Column: never persisted, only ever filled in
  // by ExpenseClaimService after a find, via attachUserNames(). submitterId
  // is nullable, so this can come back null in that case.
  submitterName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as submitterName above.
  submitterNickname: string | null;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'review_note', type: 'text', nullable: true })
  reviewNote: string | null;

  @Column({ name: 'approver_signature', type: 'text', nullable: true })
  approverSignature: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
