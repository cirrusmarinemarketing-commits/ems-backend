import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.work_progress_updates in database/schema.sql (§31). Append-only
// -- trg_work_progress_append_only rejects any UPDATE/DELETE at the DB level,
// so this module only ever creates and reads rows.
@Entity({ name: 'work_progress_updates', schema: 'hr' })
export class WorkProgressUpdate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // [Backend identity model cleanup, claude_prompt.txt] Column renamed
  // team_member_id -> user_id by migration 1788520000000
  // (OneUserColumnPerLinkPartBRenameTeamMember); the TS property name (and
  // the API's own field name) is now `userId` too -- no separate
  // TeamMember identity anywhere in this entity.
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
