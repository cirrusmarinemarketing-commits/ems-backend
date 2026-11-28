import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to accounting.journal_entries in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'journal_entries', schema: 'accounting' })
export class JournalEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'entry_number', type: 'text' })
  entryNumber: string;

  @Column({ name: 'date', type: 'date' })
  date: string;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'reference', type: 'text', nullable: true })
  reference: string | null;

  @Column({ name: 'source_type', type: 'text', nullable: true })
  sourceType: string | null;

  @Column({ name: 'source_id', type: 'uuid', nullable: true })
  sourceId: string | null;

  @Column({ name: 'total_debit', type: 'numeric', precision: 14, scale: 2 })
  totalDebit: string;

  @Column({ name: 'total_credit', type: 'numeric', precision: 14, scale: 2 })
  totalCredit: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
