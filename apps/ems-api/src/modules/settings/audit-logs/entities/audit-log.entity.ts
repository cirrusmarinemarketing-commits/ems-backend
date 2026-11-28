import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to core.audit_logs in database/schema.sql. Append-only: no updated_at column (rows are never mutated after insert).
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'audit_logs', schema: 'core' })
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId: string | null;

  @Column({ name: 'module_id', type: 'uuid', nullable: true })
  moduleId: string | null;

  @Column({ name: 'action', type: 'text' })
  action: string;

  @Column({ name: 'entity_type', type: 'text', nullable: true })
  entityType: string | null;

  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entityId: string | null;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'changes', type: 'jsonb', nullable: true })
  changes: unknown | null;

  @Column({ name: 'severity', type: 'varchar' })
  severity: string;

  @Column({ name: 'ip_address', type: 'varchar', nullable: true })
  ipAddress: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
