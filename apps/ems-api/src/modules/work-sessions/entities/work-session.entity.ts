import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.work_sessions in database/schema.sql (§31) -- the real
// check-in/check-out ledger. Exactly one of projectId/workOrderId/
// scheduledJobId/taskId must be set (chk_work_sessions_one_target), and at
// most one row per user_id may have checkOutAt IS NULL at a time
// (idx_work_sessions_one_open_per_employee, a partial unique index).
@Entity({ name: 'work_sessions', schema: 'hr' })
export class WorkSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // [Work Sessions Identity Refactoring, claude_prompt.txt] The physical
  // column was already renamed team_member_id -> user_id by migration
  // 1788520000000 (OneUserColumnPerLinkPartBRenameTeamMember); only the
  // TypeORM property name had been deliberately kept under its previous,
  // TeamMember-era field name ("it's the API's own field name"). This
  // round finishes that: the property is now `userId`, resolving directly
  // to core.users.id (the authenticated JWT user for self-service
  // check-in) -- no separate TeamMember identity. No DB change needed
  // here; the column was already `user_id`.
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'work_order_id', type: 'uuid', nullable: true })
  workOrderId: string | null;

  @Column({ name: 'scheduled_job_id', type: 'uuid', nullable: true })
  scheduledJobId: string | null;

  @Column({ name: 'task_id', type: 'uuid', nullable: true })
  taskId: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'check_in_at', type: 'timestamptz' })
  checkInAt: Date;

  // [§35] When the technician actually started the job -- distinct from
  // check_in_at (arrival at the work location). Nullable: may be set at
  // check-in time or later via WorkSessionService.startJob().
  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'check_in_selfie_storage_key', type: 'text', nullable: true })
  checkInSelfieStorageKey: string | null;

  @Column({ name: 'check_in_latitude', type: 'numeric', precision: 9, scale: 6, nullable: true })
  checkInLatitude: string | null;

  @Column({ name: 'check_in_longitude', type: 'numeric', precision: 9, scale: 6, nullable: true })
  checkInLongitude: string | null;

  @Column({ name: 'check_in_accuracy', type: 'numeric', precision: 8, scale: 2, nullable: true })
  checkInAccuracy: string | null;

  @Column({ name: 'check_out_at', type: 'timestamptz', nullable: true })
  checkOutAt: Date | null;

  // [Attendance/technician-report flow redesign] 'manual' (the DB column
  // default -- a real technician-initiated checkout) or 'auto_adjusted'
  // (the daily auto-close job closed a forgotten session -- see
  // AutoCloseSessionsTask). Mirrors hr.clock_attendance.checkout_type,
  // migration_attendance_and_auto_report_groundwork.sql.
  @Column({ name: 'checkout_type', type: 'varchar' })
  checkoutType: string;

  @Column({ name: 'check_out_selfie_storage_key', type: 'text', nullable: true })
  checkOutSelfieStorageKey: string | null;

  @Column({ name: 'check_out_latitude', type: 'numeric', precision: 9, scale: 6, nullable: true })
  checkOutLatitude: string | null;

  @Column({ name: 'check_out_longitude', type: 'numeric', precision: 9, scale: 6, nullable: true })
  checkOutLongitude: string | null;

  @Column({ name: 'check_out_accuracy', type: 'numeric', precision: 8, scale: 2, nullable: true })
  checkOutAccuracy: string | null;

  // [v17] The job status selected AT THIS checkout -- a per-session
  // historical record, distinct from the Work Order's own mutable current
  // status (which a later session's checkout would otherwise silently
  // overwrite). Null for a Project/Task-targeted session, or a session
  // that predates this column.
  @Column({ name: 'job_status_at_checkout', type: 'text', nullable: true })
  jobStatusAtCheckout: string | null;

  // GENERATED STORED in the DB (minutes between check_in_at/check_out_at) --
  // never write to this column.
  @Column({ name: 'duration_minutes', type: 'numeric', precision: 8, scale: 2, nullable: true })
  durationMinutes: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
