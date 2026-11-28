import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.compensation in database/schema.sql (§31). Pure-append salary
// history -- there is no end_date column; the row "current" as of any date
// is the one with the latest effective_date <= that date. Append-only at the
// DB level (trg_compensation_append_only), so this module only creates/reads.
@Entity({ name: 'compensation', schema: 'hr' })
export class Compensation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @Column({ name: 'compensation_type', type: 'varchar' })
  compensationType: string;

  @Column({ name: 'base_salary', type: 'numeric', precision: 14, scale: 2 })
  baseSalary: string;

  @Column({ name: 'payment_frequency', type: 'varchar' })
  paymentFrequency: string;

  @Column({ name: 'effective_date', type: 'date' })
  effectiveDate: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
