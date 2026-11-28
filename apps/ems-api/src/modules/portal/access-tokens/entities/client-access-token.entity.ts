import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to portal.client_access_tokens in database/schema.sql. created_by is
// the staff member who generated the link, NOT the client -- no client
// identity/login exists on this platform (DATABASE_V3.md §1.3). view_count/
// last_viewed_at are plain counters this app does not increment -- they are
// meant to be updated by the client-facing portal view itself, which is a
// separate, not-yet-built feature; generating/listing/revoking tokens here
// is the staff-side half only.
@Entity({ name: 'client_access_tokens', schema: 'portal' })
export class ClientAccessToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'token', type: 'text' })
  token: string;

  @Column({ name: 'label', type: 'text', nullable: true })
  label: string | null;

  @Column({ name: 'is_active', type: 'boolean' })
  isActive: boolean;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @Column({ name: 'view_count', type: 'int' })
  viewCount: number;

  @Column({ name: 'last_viewed_at', type: 'timestamptz', nullable: true })
  lastViewedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
