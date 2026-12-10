
import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'user_profiles', schema: 'core' })
export class UserProfile {
  @PrimaryColumn({
    name: 'user_id',
    type: 'uuid',
  })
  userId: string;

  @Column({
    name: 'first_name',
    type: 'text',
    nullable: true,
  })
  firstName: string | null;

  @Column({
    name: 'last_name',
    type: 'text',
    nullable: true,
  })
  lastName: string | null;

  @Column({
    name: 'email',
    type: 'text',
    nullable: true,
  })
  email: string | null;

  @Column({
    name: 'phone',
    type: 'text',
    nullable: true,
  })
  phone: string | null;

  @Column({
    name: 'avatar_path',
    type: 'text',
    nullable: true,
  })
  avatarPath: string | null;

  @Column({
    name: 'address',
    type: 'text',
    nullable: true,
  })
  address: string | null;

  @Column({
    name: 'city',
    type: 'text',
    nullable: true,
  })
  city: string | null;

  @Column({
    name: 'country',
    type: 'text',
    nullable: true,
  })
  country: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Real
  // column, confirmed in schema_dump_59(with_data).sql: `core.user_profiles.
  // nickname character varying(100)`, nullable, no default. Mapped here so
  // every existing TypeORM find()/findOne() against this entity (AuthService.
  // buildUserResponse(), UserAccessService's profileRepo lookups) picks it
  // up automatically, the same way every other plain profile column already
  // does -- no new query needed.
  @Column({
    name: 'nickname',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  nickname: string | null;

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
