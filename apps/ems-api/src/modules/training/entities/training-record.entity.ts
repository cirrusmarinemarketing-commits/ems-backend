import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.training_records in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'training_records', schema: 'hr' })
export class TrainingRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'title', type: 'text' })
  title: string;

  @Column({ name: 'category', type: 'varchar' })
  category: string;

  @Column({ name: 'type', type: 'varchar' })
  type: string;

  @Column({ name: 'provider', type: 'text', nullable: true })
  provider: string | null;

  @Column({ name: 'trainer_id', type: 'uuid', nullable: true })
  trainerId: string | null;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // trainer_name was dropped from hr.training_records -- core.users.name is
  // the only copy now. Not a @Column: never persisted, only ever filled in
  // by TrainingRecordService after a find, via attachUserNames(). Already
  // nullable before this change (an external/no-trainer-resolved session),
  // same as now when trainerId is null.
  trainerName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as trainerName above.
  trainerNickname: string | null;

  @Column({ name: 'scheduled_date', type: 'date' })
  scheduledDate: string;

  @Column({ name: 'completed_date', type: 'date', nullable: true })
  completedDate: string | null;

  @Column({ name: 'duration_hours', type: 'numeric', precision: 6, scale: 2 })
  durationHours: string;

  @Column({ name: 'location', type: 'text', nullable: true })
  location: string | null;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'max_participants', type: 'int', nullable: true })
  maxParticipants: number | null;

  @Column({ name: 'cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  cost: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
