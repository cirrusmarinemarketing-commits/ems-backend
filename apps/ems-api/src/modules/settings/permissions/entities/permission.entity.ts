import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to core.permissions in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'permissions', schema: 'core' })
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'module_id', type: 'uuid' })
  moduleId: string;

  @Column({ name: 'action', type: 'varchar' })
  action: string;

  @Column({ name: 'code', type: 'text' })
  code: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  // [HR module creation flows, claude_prompt.txt] Flow 2, step 2: "each
  // permission's domain (field / office / shared) shown". The column
  // already exists in core.permissions (core.permission_domain enum,
  // default 'shared') and is already read elsewhere in this codebase
  // (PermissionsService.getPermissionDomain, auth/permissions.service.ts)
  // via a raw query against the same column -- this entity itself just
  // never mapped it, so GET /settings/permissions could not return it.
  // Read-only addition: no schema change, no new write path.
  @Column({ name: 'domain', type: 'varchar' })
  domain: 'field' | 'office' | 'shared';

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
