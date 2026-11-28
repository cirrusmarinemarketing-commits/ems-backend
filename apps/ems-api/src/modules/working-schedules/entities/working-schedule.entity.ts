import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.working_schedules in database/schema.sql (§32). Pure-append
// schedule history -- there is no end_date column; the row "current" as of
// any date is the one with the latest effective_date <= that date (same
// resolution pattern as hr.compensation). Append-only at the DB level
// (trg_working_schedule_append_only), so this module only creates/reads.
@Entity({ name: 'working_schedules', schema: 'hr' })
export class WorkingSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @Column({ name: 'working_days_per_week', type: 'smallint' })
  workingDaysPerWeek: number;

  @Column({ name: 'hours_per_day', type: 'numeric', precision: 4, scale: 2 })
  hoursPerDay: string;

  // [§33] Nullable -- a schedule without clock-of-day boundaries still works
  // for payroll's ratio-based expected-hours approximation; it just can't
  // produce late/early/OT figures in the attendance log.
  @Column({ name: 'start_time', type: 'time', nullable: true })
  startTime: string | null;

  @Column({ name: 'end_time', type: 'time', nullable: true })
  endTime: string | null;

  @Column({ name: 'effective_date', type: 'date' })
  effectiveDate: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
