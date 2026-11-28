import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.work_progress_updates in database/schema.sql (§31). Append-only
// -- trg_work_progress_append_only rejects any UPDATE/DELETE at the DB level,
// so this module only ever creates and reads rows.
@Entity({ name: 'work_progress_updates', schema: 'hr' })
export class WorkProgressUpdate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // [One user column per person link] Column renamed team_member_id ->
  // user_id (claude_prompt.txt / PROGRESS_LOG.md v30) -- TS property name
  // kept exactly as teamMemberId since it's the API's own field name.
  @Column({ name: 'user_id', type: 'uuid' })
  teamMemberId: string;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'work_order_id', type: 'uuid', nullable: true })
  workOrderId: string | null;

  @Column({ name: 'scheduled_job_id', type: 'uuid', nullable: true })
  scheduledJobId: string | null;

  @Column({ name: 'task_id', type: 'uuid', nullable: true })
  taskId: string | null;

  @Column({ name: 'progress_percent', type: 'smallint', nullable: true })
  progressPercent: number | null;

  @Column({ name: 'status', type: 'text', nullable: true })
  status: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
