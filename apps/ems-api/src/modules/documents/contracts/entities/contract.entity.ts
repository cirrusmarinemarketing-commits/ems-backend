import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to operations.contracts in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'contracts', schema: 'operations' })
export class Contract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_number', type: 'text' })
  contractNumber: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'contract_type', type: 'text' })
  contractType: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'counterparty_name', type: 'text', nullable: true })
  counterpartyName: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate: string | null;

  @Column({ name: 'value', type: 'numeric', precision: 14, scale: 2, nullable: true })
  value: string | null;

  @Column({ name: 'currency', type: 'varchar', length: 3, nullable: true })
  currency: string | null;

  @Column({ name: 'billing_cycle', type: 'text', nullable: true })
  billingCycle: string | null;

  @Column({ name: 'terms', type: 'text', nullable: true })
  terms: string | null;

  @Column({ name: 'signatories', type: 'text', array: true, nullable: true })
  signatories: string[] | null;

  @Column({ name: 'tags', type: 'text', array: true, nullable: true })
  tags: string[] | null;

  @Column({ name: 'document_url', type: 'text', nullable: true })
  documentUrl: string | null;

  @Column({ name: 'renewal_reminder_days', type: 'int', nullable: true })
  renewalReminderDays: number | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
