import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to core.notification_preferences in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'notification_preferences', schema: 'core' })
export class NotificationPreference {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'module_id', type: 'uuid' })
  moduleId: string;

  @Column({ name: 'channel', type: 'varchar' })
  channel: string;

  @Column({ name: 'is_enabled', type: 'boolean' })
  isEnabled: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
