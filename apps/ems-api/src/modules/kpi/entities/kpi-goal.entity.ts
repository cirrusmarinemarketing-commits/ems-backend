import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to performance.kpi_goals in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'kpi_goals', schema: 'performance' })
export class KpiGoal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'category', type: 'text' })
  category: string;

  @Column({ name: 'metric_type', type: 'text' })
  metricType: string;

  @Column({ name: 'unit', type: 'text', nullable: true })
  unit: string | null;

  @Column({ name: 'target_value', type: 'numeric', precision: 14, scale: 2 })
  targetValue: string;

  @Column({ name: 'current_value', type: 'numeric', precision: 14, scale: 2 })
  currentValue: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'frequency', type: 'text' })
  frequency: string;

  @Column({ name: 'assigned_to', type: 'uuid', nullable: true })
  assignedTo: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'milestones', type: 'jsonb', nullable: true })
  milestones: unknown | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
