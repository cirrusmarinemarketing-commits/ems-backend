import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'work_orders', schema: 'operations' })
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'number', type: 'text' })
  number: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'type', type: 'varchar' })
  type: string;

  // operations.job_system (nullable)
  @Column({ name: 'job_system', type: 'varchar', nullable: true })
  jobSystem: string | null;

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 1 File A(e): new nullable column -- the existing
  // /work-orders route never sets this (CreateWorkOrderDto/
  // UpdateWorkOrderDto don't have it), so it stays null for every work
  // order created through that unchanged path.
  @Column({ name: 'work_type_id', type: 'uuid', nullable: true })
  workTypeId: string | null;

  // claude_prompt.txt ("Phase 1 — Work Order Job Classification Database
  // Schema & Migration"), Section 3: new nullable FK columns -- schema
  // only this phase, per the task's own scope (no Master CRUD API, no
  // Work Order API change yet). CreateWorkOrderDto/UpdateWorkOrderDto
  // are deliberately NOT touched this round, so these three columns stay
  // unset for every work order created/updated through the existing,
  // unchanged routes -- exactly how `workTypeId` above already behaves.
  // Plain uuid columns, not `@ManyToOne` relations, matching every other
  // foreign key in this entity (and the rest of this codebase's 112
  // entity files, only 1 of which uses TypeORM relation decorators at
  // all).
  @Column({ name: 'job_system_id', type: 'uuid', nullable: true })
  jobSystemId: string | null;

  @Column({ name: 'job_action_id', type: 'uuid', nullable: true })
  jobActionId: string | null;

  // Section 8: "Do not implement ... Job Code generation ... in this
  // phase" -- the column exists (so the Backend implementation phase
  // can populate it without a further migration) but nothing in this
  // round ever writes to it; every row's value is NULL after this
  // migration's up(), new or backfilled.
  @Column({ name: 'job_code', type: 'text', nullable: true })
  jobCode: string | null;

  @Column({ name: 'priority', type: 'varchar' })
  priority: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'asset_id', type: 'uuid', nullable: true })
  assetId: string | null;

  @Column({ name: 'project_id', type: 'uuid' })
  projectId: string;

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assignedTo: string | null;

  @Column({ name: 'requested_by', type: 'uuid', nullable: true })
  requestedBy: string | null;

  @Column({ name: 'schedule_start', type: 'date' })
  scheduleStart: string;

  @Column({ name: 'schedule_end', type: 'date' })
  scheduleEnd: string;

  @Column({ name: 'billable', type: 'boolean' })
  billable: boolean;

  @Column({ name: 'completed_date', type: 'date', nullable: true })
  completedDate: string | null;

  @Column({ name: 'estimated_hours', type: 'numeric', precision: 6, scale: 2, nullable: true })
  estimatedHours: string | null;

  @Column({ name: 'actual_hours', type: 'numeric', precision: 6, scale: 2, nullable: true })
  actualHours: string | null;

  @Column({ name: 'estimated_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  estimatedCost: string | null;

  @Column({ name: 'actual_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  actualCost: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}