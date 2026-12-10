import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.payroll_records in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'payroll_records', schema: 'hr' })
export class PayrollRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // employee_name was dropped from hr.payroll_records -- core.users.name is
  // the only copy now. Not a @Column: never persisted, only ever filled in
  // by PayrollRecordService after a find, via attachUserNames(). This means
  // a FINALIZED (approved/paid) record's displayed name now follows the
  // employee's CURRENT core.users.name, not a frozen-at-finalization
  // snapshot -- deliberate per the task (no snapshot mechanism added); see
  // v31's Find 1 for how many existing finalized rows this would actually
  // change (none, live data is empty).
  employeeName: string;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as employeeName above.
  employeeNickname: string | null;

  @Column({ name: 'department', type: 'text', nullable: true })
  department: string | null;

  @Column({ name: 'role', type: 'text', nullable: true })
  role: string | null;

  @Column({ name: 'pay_period_start', type: 'date' })
  payPeriodStart: string;

  @Column({ name: 'pay_period_end', type: 'date' })
  payPeriodEnd: string;

  @Column({ name: 'pay_date', type: 'date' })
  payDate: string;

  @Column({ name: 'pay_type', type: 'varchar' })
  payType: string;

  @Column({ name: 'basic_pay', type: 'numeric', precision: 14, scale: 2 })
  basicPay: string;

  @Column({ name: 'overtime', type: 'numeric', precision: 14, scale: 2, nullable: true })
  overtime: string | null;

  @Column({ name: 'bonus', type: 'numeric', precision: 14, scale: 2, nullable: true })
  bonus: string | null;

  @Column({ name: 'commission', type: 'numeric', precision: 14, scale: 2, nullable: true })
  commission: string | null;

  @Column({ name: 'allowances', type: 'numeric', precision: 14, scale: 2, nullable: true })
  allowances: string | null;

  @Column({ name: 'gross_pay', type: 'numeric', precision: 14, scale: 2, nullable: true })
  grossPay: string | null;

  @Column({ name: 'tax_deduction', type: 'numeric', precision: 14, scale: 2, nullable: true })
  taxDeduction: string | null;

  @Column({ name: 'social_security', type: 'numeric', precision: 14, scale: 2, nullable: true })
  socialSecurity: string | null;

  @Column({ name: 'health_insurance', type: 'numeric', precision: 14, scale: 2, nullable: true })
  healthInsurance: string | null;

  @Column({ name: 'other_deductions', type: 'numeric', precision: 14, scale: 2, nullable: true })
  otherDeductions: string | null;

  @Column({ name: 'total_deductions', type: 'numeric', precision: 14, scale: 2, nullable: true })
  totalDeductions: string | null;

  @Column({ name: 'net_pay', type: 'numeric', precision: 14, scale: 2, nullable: true })
  netPay: string | null;

  @Column({ name: 'hours_worked', type: 'numeric', precision: 6, scale: 2, nullable: true })
  hoursWorked: string | null;

  @Column({ name: 'hourly_rate', type: 'numeric', precision: 14, scale: 2, nullable: true })
  hourlyRate: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  // §31 additions -- see hr.guard_payroll_finalization() in schema.sql for
  // the trigger that makes 'approved'/'paid' actually immutable.
  @Column({ name: 'payroll_period_id', type: 'uuid', nullable: true })
  payrollPeriodId: string | null;

  @Column({ name: 'adjusts_record_id', type: 'uuid', nullable: true })
  adjustsRecordId: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approvedBy: string | null;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;
}
