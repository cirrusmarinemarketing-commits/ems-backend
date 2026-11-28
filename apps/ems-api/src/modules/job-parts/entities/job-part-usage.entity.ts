import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to operations.job_part_usages (v31 -- Job Parts / Work-Order-Centric
// Usage). Per-technician attribution of a SHARED job_parts row's
// quantity_used -- append-only (trg_job_part_usages_append_only rejects any
// UPDATE/DELETE), and a DB trigger rolls each inserted row into its parent
// job_parts.quantity_used/status/used_at automatically
// (operations.job_part_usages_after_insert), so this module only ever
// creates and reads rows; it never writes to job_parts directly for a use()
// action.
@Entity({ name: 'job_part_usages', schema: 'operations' })
export class JobPartUsage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'job_part_id', type: 'uuid' })
  jobPartId: string;

  // [One user column per person link] Column renamed team_member_id ->
  // user_id (claude_prompt.txt / PROGRESS_LOG.md v30) -- TS property name
  // kept exactly as teamMemberId since it's the API's own field name.
  @Column({ name: 'user_id', type: 'uuid' })
  teamMemberId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
