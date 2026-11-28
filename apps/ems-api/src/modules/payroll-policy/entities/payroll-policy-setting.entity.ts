import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.payroll_policy_settings in database/schema.sql (§32). Every
// rate is nullable -- NULL means "not yet configured", and the payroll
// calculation engine skips that component (with a warning) rather than
// guessing a legal rate this codebase never defined. Append-only, same
// resolution pattern as hr.compensation (latest effective_date <= as-of).
@Entity({ name: 'payroll_policy_settings', schema: 'hr' })
export class PayrollPolicySetting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'effective_date', type: 'date' })
  effectiveDate: string;

  @Column({ name: 'social_security_employee_rate', type: 'numeric', precision: 6, scale: 4, nullable: true })
  socialSecurityEmployeeRate: string | null;

  @Column({ name: 'social_security_employer_rate', type: 'numeric', precision: 6, scale: 4, nullable: true })
  socialSecurityEmployerRate: string | null;

  @Column({ name: 'social_security_salary_cap', type: 'numeric', precision: 14, scale: 2, nullable: true })
  socialSecuritySalaryCap: string | null;

  @Column({ name: 'social_security_eligible_employment_types', type: 'text', array: true })
  socialSecurityEligibleEmploymentTypes: string[];

  @Column({ name: 'overtime_rate_multiplier', type: 'numeric', precision: 5, scale: 2, nullable: true })
  overtimeRateMultiplier: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
