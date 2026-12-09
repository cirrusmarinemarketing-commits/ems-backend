// import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// // [Adapt ems-backend to the new core.users schema, claude_prompt.txt] Maps
// // to core.users. `can_login` is gone -- everyone in core.users can log in
// // now (decision 1), so this entity (and TeamMember.entity.ts, the other
// // facade over this same table) no longer need to distinguish "a login" from
// // "a person" at all; both endpoint families now work over the same universe
// // of rows (decision 7). `avatarUrl` is now `profile` (decision 5, same
// // rename on both entities). `role`/`status`/`notes`/`accessScope` are
// // dropped outright (decisions 4) -- none of them existed on this entity's
// // own response shape before either, so no response-shape change there.
// // `isTechnician` is computed (decision 3), not a stored column -- see
// // attach-is-technician.util.ts; declared here as a plain (non-@Column)
// // property, same as on TeamMember.entity.ts, so both entities expose
// // identical "same person fields" per decision 7.
// @Entity({ name: 'users', schema: 'core' })
// export class User {
//   @PrimaryGeneratedColumn('uuid')
//   id: string;

//   // [Adapt ems-backend to the new core.users schema] Untouched column,
//   // untouched meaning (decision 8) -- new people get NULL here; nothing in
//   // the username/password login path needs a value.
//   @Column({ name: 'external_subject', type: 'text', nullable: true })
//   externalSubject: string | null;

//   @Column({ type: 'text', nullable: true })
//   name: string | null;

//   @Column({ type: 'text' })
//   username: string;

//   @Column({ type: 'text', nullable: true })
//   email: string | null;

//   @Column({ type: 'text', nullable: true })
//   phone: string | null;

//   @Column({ name: 'profile', type: 'text', nullable: true })
//   profile: string | null;

//   // [§38] bcrypt hash, never plaintext. `select: false` -- excluded from
//   // every default find()/findOne() so it can never leak through a normal
//   // query; AuthService/UserAccessService explicitly re-select it only
//   // where a password actually needs to be checked or replaced.
//   @Column({ name: 'password_hash', type: 'text', nullable: true, select: false })
//   passwordHash: string | null;

//   @Column({ name: 'is_active', type: 'boolean' })
//   isActive: boolean;

//   @Column({
//     name: 'employee_code',
//     type: 'bigint',
//     nullable: true,
//     transformer: {
//       to: (value: number | null | undefined) => value ?? null,
//       from: (value: string | null) => (value === null ? null : Number(value)),
//     },
//   })
//   employeeCode: number | null;

//   @Column({ name: 'department', type: 'text', nullable: true })
//   department: string | null;

//   @Column({ name: 'address', type: 'text', nullable: true })
//   address: string | null;

//   @Column({ name: 'city', type: 'text', nullable: true })
//   city: string | null;

//   @Column({ name: 'country', type: 'text', nullable: true })
//   country: string | null;

//   @Column({ name: 'employment_type', type: 'varchar', nullable: true })
//   employmentType: string | null;

//   @Column({ name: 'start_date', type: 'date', nullable: true })
//   startDate: string | null;

//   // [Restore access_scope, make it editable, add profile photo upload,
//   // claude_prompt.txt] Restored -- see TeamMember.entity.ts's identical
//   // column for the full history/reasoning; both entities map the same
//   // underlying core.users.access_scope column, per decision 7 ("same
//   // person fields" on both endpoint families).
//   @Column({ name: 'access_scope', type: 'varchar', nullable: true })
//   accessScope: string | null;

//   // Not a @Column -- see class comment. Set by attachIsTechnician() after
//   // every fetch.
//   isTechnician = false;

//   @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
//   lastLoginAt: Date | null;

//   @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
//   createdAt: Date;

//   @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
//   updatedAt: Date;
// }


import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

// claude_prompt.txt ("update the backend code so it matches this schema"):
// is_active, access_scope and sessions_invalidated_at moved to
// core.user_accounts (see UserAccount entity) -- no longer real columns
// on core.users, so they are not @Column-mapped here any more.
// isActive/accessScope stay as plain (non-@Column) properties, same as
// isTechnician on TeamMember.entity.ts, so UserAccessService's existing
// API response shape (which already included both) is unchanged --
// UserAccessService populates them from UserAccount after fetching.
@Entity({ name: 'users', schema: 'core' })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // [Company/department/role rules, claude_prompt.txt] "core.users.
  // company_id is NOT NULL (FK to core.companies). A trigger fills
  // company_id from the department whenever department_id is set." Plain
  // uuid column, no relation decorator, matching this codebase's existing
  // convention for every other companyId column.
  @Column({
    name: 'company_id',
    type: 'uuid',
  })
  companyId: string;

  @Column({
    name: 'department_id',
    type: 'uuid',
    nullable: true,
  })
  departmentId: string | null;

  isActive?: boolean;
  accessScope?: string | null;

  // Not a @Column -- `profile` is a real column on core.users (confirmed
  // directly against the live database), but every read/write path for it
  // goes through raw SQL in profile-photo.util.ts rather than the ORM
  // (same reasoning as isActive/accessScope above: TypeORM's default
  // find()/findOne() never selects it, so it is declared here only as a
  // plain property for callers that populate it themselves).
  profile?: string | null;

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
