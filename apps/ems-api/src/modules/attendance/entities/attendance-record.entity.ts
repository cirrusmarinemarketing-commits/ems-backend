import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'attendance_records', schema: 'hr' })
export class AttendanceRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  employeeName: string;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as employeeName above.
  employeeNickname: string | null;

  @Column({ name: 'date', type: 'date' })
  date: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'check_in_at', type: 'timestamptz', nullable: true })
  checkInAt: Date | null;

  @Column({ name: 'check_out_at', type: 'timestamptz', nullable: true })
  checkOutAt: Date | null;

  @Column({ name: 'hours_worked', type: 'numeric', precision: 6, scale: 2, nullable: true })
  hoursWorked: string | null;

  @Column({ name: 'overtime_hours', type: 'numeric', precision: 6, scale: 2, nullable: true })
  overtimeHours: string | null;

  @Column({ name: 'leave_type', type: 'text', nullable: true })
  leaveType: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
