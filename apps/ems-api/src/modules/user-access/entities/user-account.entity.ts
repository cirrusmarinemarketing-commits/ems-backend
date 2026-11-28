
import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'user_accounts', schema: 'core' })
export class UserAccount {
  @PrimaryColumn({
    name: 'user_id',
    type: 'uuid',
  })
  userId: string;

  @Column({
    name: 'username',
    type: 'text',
  })
  username: string;

  @Column({
    name: 'password_hash',
    type: 'text',
    nullable: true,
    select: false,
  })
  passwordHash: string | null;

  @Column({
    name: 'external_subject',
    type: 'text',
    nullable: true,
  })
  externalSubject: string | null;

  @Column({
    name: 'last_login_at',
    type: 'timestamptz',
    nullable: true,
  })
  lastLoginAt: Date | null;

  // claude_prompt.txt ("update the backend code so it matches this
  // schema"): moved here from core.users -- see User entity's own comment.
  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive: boolean;

  @Column({
    name: 'access_scope',
    type: 'varchar',
    nullable: true,
  })
  accessScope: string | null;

  @Column({
    name: 'sessions_invalidated_at',
    type: 'timestamptz',
    nullable: true,
  })
  sessionsInvalidatedAt: Date | null;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt: Date;
}
