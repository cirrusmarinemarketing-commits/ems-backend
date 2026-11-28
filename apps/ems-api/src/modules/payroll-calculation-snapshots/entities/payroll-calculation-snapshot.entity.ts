import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.payroll_calculation_snapshots in database/schema.sql (§32) --
// the frozen calculation inputs behind one hr.payroll_records row. Written
// only by PayrollPeriodService.calculate() (never directly via a public
// write endpoint); read here for the Accountant's calculation-breakdown
// view. One row per payroll record (UNIQUE payroll_record_id) -- a
// recalculation replaces it, same as payroll_line_items.
@Entity({ name: 'payroll_calculation_snapshots', schema: 'hr' })
export class PayrollCalculationSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'payroll_record_id', type: 'uuid' })
  payrollRecordId: string;

  @Column({ name: 'working_schedule_id', type: 'uuid', nullable: true })
  workingScheduleId: string | null;

  @Column({ name: 'policy_settings_id', type: 'uuid', nullable: true })
  policySettingsId: string | null;

  @Column({ name: 'working_days_per_week_used', type: 'smallint', nullable: true })
  workingDaysPerWeekUsed: number | null;

  @Column({ name: 'hours_per_day_used', type: 'numeric', precision: 4, scale: 2, nullable: true })
  hoursPerDayUsed: string | null;

  @Column({ name: 'working_days_in_period', type: 'numeric', precision: 5, scale: 2 })
  workingDaysInPeriod: string;

  @Column({ name: 'expected_hours', type: 'numeric', precision: 8, scale: 2 })
  expectedHours: string;

  @Column({ name: 'actual_hours', type: 'numeric', precision: 8, scale: 2 })
  actualHours: string;

  @Column({ name: 'overtime_hours', type: 'numeric', precision: 8, scale: 2 })
  overtimeHours: string;

  @Column({ name: 'overtime_rate_multiplier_used', type: 'numeric', precision: 5, scale: 2, nullable: true })
  overtimeRateMultiplierUsed: string | null;

  @Column({ name: 'paid_leave_days', type: 'numeric', precision: 5, scale: 2 })
  paidLeaveDays: string;

  @Column({ name: 'unpaid_leave_days', type: 'numeric', precision: 5, scale: 2 })
  unpaidLeaveDays: string;

  @Column({ name: 'absent_days', type: 'numeric', precision: 5, scale: 2 })
  absentDays: string;

  @Column({ name: 'social_security_eligible', type: 'boolean' })
  socialSecurityEligible: boolean;

  @Column({ name: 'social_security_rate_used', type: 'numeric', precision: 6, scale: 4, nullable: true })
  socialSecurityRateUsed: string | null;

  @Column({ name: 'social_security_base_used', type: 'numeric', precision: 14, scale: 2, nullable: true })
  socialSecurityBaseUsed: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
