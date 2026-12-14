import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to hr.work_assignments in database/schema.sql (§31). Exactly one of
// projectId/workOrderId/scheduledJobId/taskId must be set -- enforced by the
// DB's chk_work_assignments_one_target CHECK, not TypeORM.
@Entity({ name: 'work_assignments', schema: 'hr' })
export class WorkAssignment {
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

  @Column({ name: 'is_primary', type: 'boolean' })
  isPrimary: boolean;

  @Column({ name: 'assignment_role', type: 'text', nullable: true })
  assignmentRole: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'assigned_at', type: 'timestamptz' })
  assignedAt: Date;

  @Column({ name: 'assigned_by', type: 'uuid', nullable: true })
  assignedBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
