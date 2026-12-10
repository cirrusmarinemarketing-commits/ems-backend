import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.leave_requests in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'leave_requests', schema: 'hr' })
export class LeaveRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'employee_id', type: 'uuid', nullable: true })
  employeeId: string | null;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // employee_name was dropped from hr.leave_requests -- core.users.name is
  // the only copy now. Not a @Column: never persisted, only ever filled in
  // by LeaveRequestService after a find, via attachUserNames(). employeeId
  // is nullable on this table, so this can come back null (it couldn't
  // before -- employee_name was NOT NULL) when a row has no employeeId;
  // Find 1 (v31) confirmed no live row is in that state today, and the
  // create() path already requires employeeId.
  employeeName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as employeeName above.
  employeeNickname: string | null;

  @Column({ name: 'type', type: 'varchar' })
  type: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'days', type: 'numeric', precision: 5, scale: 2 })
  days: string;

  @Column({ name: 'reason', type: 'text', nullable: true })
  reason: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  // §32: the payroll decision, independent of the employee's own `type`
  // pick above -- see chk_leave_requests_payroll_treatment_requires_approval
  // in schema.sql. Only ever set by the review/approve action, never by the
  // employee's own create request.
  @Column({ name: 'payroll_treatment', type: 'varchar', nullable: true })
  payrollTreatment: string | null;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ name: 'review_note', type: 'text', nullable: true })
  reviewNote: string | null;

  @Column({ name: 'approver_signature', type: 'text', nullable: true })
  approverSignature: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
