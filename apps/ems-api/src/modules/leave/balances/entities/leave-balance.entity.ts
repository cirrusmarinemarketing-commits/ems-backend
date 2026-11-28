import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.leave_balances in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'leave_balances', schema: 'hr' })
export class LeaveBalance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @Column({ name: 'year', type: 'int' })
  year: number;

  @Column({ name: 'annual', type: 'numeric', precision: 5, scale: 2 })
  annual: string;

  @Column({ name: 'sick', type: 'numeric', precision: 5, scale: 2 })
  sick: string;

  @Column({ name: 'other', type: 'numeric', precision: 5, scale: 2 })
  other: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
