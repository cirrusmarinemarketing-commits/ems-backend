import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to operations.scheduled_jobs in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'scheduled_jobs', schema: 'operations' })
export class ScheduledJob {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'job_number', type: 'text' })
  jobNumber: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'job_type', type: 'text' })
  jobType: string;

  @Column({ name: 'priority', type: 'varchar' })
  priority: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'scheduled_date', type: 'date' })
  scheduledDate: string;

  @Column({ name: 'scheduled_start_time', type: 'timestamptz', nullable: true })
  scheduledStartTime: Date | null;

  @Column({ name: 'scheduled_end_time', type: 'timestamptz', nullable: true })
  scheduledEndTime: Date | null;

  @Column({ name: 'actual_start_time', type: 'timestamptz', nullable: true })
  actualStartTime: Date | null;

  @Column({ name: 'actual_end_time', type: 'timestamptz', nullable: true })
  actualEndTime: Date | null;

  @Column({ name: 'completion_notes', type: 'text', nullable: true })
  completionNotes: string | null;

  @Column({ name: 'location', type: 'text', nullable: true })
  location: string | null;

  // [Priority-5 follow-up fix] schema.sql has a real client_id column here
  // (crm.clients FK, ON DELETE SET NULL) that this entity never mapped --
  // confirmed by diffing against database/schema.sql. client_name (below)
  // is the required snapshot that already existed; client_id is the actual
  // FK, independent of project_id (DATABASE_V3.md §15/§24B.1 -- a dispatched
  // job can exist with no project wrapper at all).
  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'client_name', type: 'text', nullable: true })
  clientName: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 3.2: new, nullable (migration 1796201000000-
  // ScheduledJobWorkOrderLink), ON DELETE SET NULL -- establishes the
  // relationship WorkOrderService.cancelScheduledJobsForWorkOrder() needs
  // to find "every scheduled job belonging to this work order" when the
  // work order transitions to cancelled. See that migration's own comment
  // for why this reverses DATABASE_V3.md's prior "confirmed distinct,
  // unlinked concepts" documentation -- a deliberate, task-authorized
  // decision, not a contradiction left unexplained.
  @Column({ name: 'work_order_id', type: 'uuid', nullable: true })
  workOrderId: string | null;

  @Column({ name: 'required_skills', type: 'text', array: true, nullable: true })
  requiredSkills: string[] | null;

  @Column({ name: 'required_equipment', type: 'text', array: true, nullable: true })
  requiredEquipment: string[] | null;

  @Column({ name: 'recurring_pattern', type: 'text', nullable: true })
  recurringPattern: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
