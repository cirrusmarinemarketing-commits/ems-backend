import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to operations.safety_incidents in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'safety_incidents', schema: 'operations' })
export class SafetyIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'incident_number', type: 'text' })
  incidentNumber: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'type', type: 'varchar' })
  type: string;

  @Column({ name: 'severity', type: 'varchar' })
  severity: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'incident_date', type: 'date' })
  incidentDate: string;

  @Column({ name: 'incident_time', type: 'time', nullable: true })
  incidentTime: string | null;

  @Column({ name: 'location', type: 'text' })
  location: string;

  @Column({ name: 'reported_by', type: 'uuid' })
  reportedBy: string;

  @Column({ name: 'involved_persons', type: 'text', nullable: true })
  involvedPersons: string | null;

  @Column({ name: 'witnesses', type: 'text', nullable: true })
  witnesses: string | null;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'immediate_actions', type: 'text', nullable: true })
  immediateActions: string | null;

  @Column({ name: 'root_cause', type: 'text', nullable: true })
  rootCause: string | null;

  @Column({ name: 'injury_details', type: 'text', nullable: true })
  injuryDetails: string | null;

  @Column({ name: 'medical_attention', type: 'boolean', nullable: true })
  medicalAttention: boolean | null;

  @Column({ name: 'lost_work_days', type: 'int', nullable: true })
  lostWorkDays: number | null;

  @Column({ name: 'estimated_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  estimatedCost: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'closed_date', type: 'date', nullable: true })
  closedDate: string | null;

  @Column({ name: 'closed_by', type: 'uuid', nullable: true })
  closedBy: string | null;

  @Column({ name: 'attachments', type: 'jsonb' })
  attachments: unknown;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
