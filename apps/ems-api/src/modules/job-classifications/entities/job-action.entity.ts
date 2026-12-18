import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// claude_prompt.txt ("Phase 1 — Work Order Job Classification Database
// Schema & Migration"): maps to operations.job_actions
// (1796207000000-WorkOrderJobClassification) -- the Master Table
// replacement for the existing (still-live, kept this phase)
// operations.work_nature enum. Same shape/reasoning as
// job-system.entity.ts's own JobSystemMaster; named `JobActionMaster`
// for the same collision-avoidance reason, even though no `JobAction`
// enum exists yet today (work_nature's own app-layer mirror, if one is
// ever added in the Backend implementation phase, would otherwise want
// this exact name).
@Entity({ name: 'job_actions', schema: 'operations' })
export class JobActionMaster {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  code: number;

  @Column({ type: 'text' })
  name: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
