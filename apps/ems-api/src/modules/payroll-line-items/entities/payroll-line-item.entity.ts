import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.payroll_line_items in database/schema.sql (§31) -- the
// auditable earnings/deductions breakdown behind a single hr.payroll_records
// row (DATABASE_V3.md §31 -- "preserve the calculation breakdown", not just
// a final net_pay number). component_code_snapshot/component_name_snapshot
// are frozen at write time so a later rename/deactivation of the catalog
// entry in hr.payroll_components never rewrites historical payroll.
@Entity({ name: 'payroll_line_items', schema: 'hr' })
export class PayrollLineItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'payroll_record_id', type: 'uuid' })
  payrollRecordId: string;

  @Column({ name: 'component_id', type: 'uuid', nullable: true })
  componentId: string | null;

  @Column({ name: 'component_code_snapshot', type: 'text' })
  componentCodeSnapshot: string;

  @Column({ name: 'component_name_snapshot', type: 'text' })
  componentNameSnapshot: string;

  @Column({ name: 'component_type', type: 'varchar' })
  componentType: string;

  @Column({ name: 'amount', type: 'numeric', precision: 14, scale: 2 })
  amount: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
