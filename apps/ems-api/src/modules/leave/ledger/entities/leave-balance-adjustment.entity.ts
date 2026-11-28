import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.leave_balance_adjustments in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'leave_balance_adjustments', schema: 'hr' })
export class LeaveBalanceAdjustment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @Column({ name: 'year', type: 'int' })
  year: number;

  @Column({ name: 'leave_type', type: 'varchar' })
  leaveType: string;

  @Column({ name: 'amount', type: 'numeric', precision: 6, scale: 2 })
  amount: string;

  @Column({ name: 'reason', type: 'text' })
  reason: string;

  @Column({ name: 'related_leave_request_id', type: 'uuid', nullable: true })
  relatedLeaveRequestId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
