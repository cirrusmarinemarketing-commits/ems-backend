import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.payroll_components in database/schema.sql (§31) -- the
// configurable earning/deduction catalog referenced by hr.payroll_line_items
// so payroll calculation isn't hard-coded to a fixed set of earning/
// deduction types (DATABASE_V3.md §31 -- "Prefer a configurable payroll
// component structure").
@Entity({ name: 'payroll_components', schema: 'hr' })
export class PayrollComponent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'code', type: 'text' })
  code: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'component_type', type: 'varchar' })
  componentType: string;

  @Column({ name: 'is_statutory', type: 'boolean' })
  isStatutory: boolean;

  @Column({ name: 'is_active', type: 'boolean' })
  isActive: boolean;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
