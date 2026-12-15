import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// [Adapt ems-backend to the new core.users schema, claude_prompt.txt]
// core.users was redesigned: every row is now simply a person who can log
// in (can_login/is_employee are gone -- there is no distinction left to
// filter on). This is still the same physical table UserAccessService's
// own User entity maps to -- two TypeORM entity classes over one table,
// each exposing the field subset its own module's API contract needs
// (decision 7: "the two endpoint families stay... both work on all rows of
// core.users with the same person fields"); both are read-only metadata
// (synchronize is permanently false), so this remains safe.
//
// Removed entirely this round: `role` (job_title, dropped outright, no
// replacement), `status` (dropped -- isActive is now the only
// active/inactive signal, same as User.entity.ts already exposed),
// `notes` (dropped outright), `accessScope` (dropped outright -- see the
// v45 report's Find 3 for exactly what this changes), `userId` getter and
// `canLogin` column (the "employee vs. login" distinction this property
// existed to bridge no longer exists -- every person's own id already IS
// their login id). `avatar` is now `profile` (decision 5, same rename on
// both entities). `isTechnician` is no longer a real column -- it's
// computed (decision 3: true iff the person holds the role named
// "Technician") via attachIsTechnician(), called by every
// TeamMemberService method that returns a row; declared here as a plain
// (non-@Column) property so toJSON() below can still serialize it.
// claude_prompt.txt ("update the backend code so it matches this schema"):
// core.users was further split -- it now holds only id, name, profile,
// department_id, created_at, updated_at. username/password_hash/
// external_subject/last_login_at/is_active/access_scope/
// sessions_invalidated_at moved to core.user_accounts; email/phone/
// address/city/country moved to core.user_profiles (alongside
// first_name/last_name/avatar_path, not used by this facade);
// employee_code/start_date/employment_type moved to core.employees.
// core.users.department (text) no longer exists at all -- department is
// now only department_id (core.departments.name, joined).
//
// This entity still maps the real @Entity/@Column pair for exactly what
// core.users itself now has (id, name, profile, departmentId, createdAt,
// updatedAt) -- real repository operations (TeamMemberService's own
// create/update, and the plain existence/`.name` lookups other modules
// make via @InjectRepository(TeamMember), e.g. device-scans.service.ts,
// work-orders.service.ts) still work unchanged against those columns.
// Every other field below is now a plain (non-@Column) property, same
// pattern as the pre-existing `isTechnician` -- populated by
// TeamMemberService composing across user_accounts/user_profiles/
// employees/departments (mirroring AuthService.buildUserResponse's own
// multi-table composition), so the API response shape (toJSON() below) is
// unchanged. A row hydrated directly by @InjectRepository(TeamMember)
// elsewhere (not through TeamMemberService) will have these plain fields
// `undefined` -- fine, since every current such caller only ever reads
// `.id`/`.name`.
@Entity({ name: 'users', schema: 'core' })
export class TeamMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'name', type: 'text' })
  name: string;

  @Column({ name: 'profile', type: 'text', nullable: true })
  profile: string | null;

  @Column({ name: 'department_id', type: 'uuid', nullable: true })
  departmentId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  // -- Plain fields below: not real columns on core.users any more, see
  // the class comment above. Populated by TeamMemberService.

  username: string;

  // The department's NAME (resolved from departmentId via core.departments
  // -- core.users.department, the old text column, no longer exists).
  department: string | null;

  email: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] From
  // core.user_profiles.nickname -- composed in by TeamMemberService the
  // same way email/phone/address/city/country already are.
  nickname: string | null;

  phone: string | null;

  address: string | null;

  city: string | null;

  country: string | null;

  employmentType: string | null;

  startDate: string | null;

  // [Restore access_scope, make it editable, add profile photo upload,
  // claude_prompt.txt] Restored -- was dropped outright by v45, then
  // restored by hand on cirrus_db (restore_access_scope.sql) because it
  // was dropped "by mistake" and its PermissionGuard/technician-reports
  // behavior is important and must come back exactly as it was. Same
  // plain-`string | null` column shape as `employmentType` above (the enum
  // lives only in the DTOs' own validators, same existing pattern).
  // Editable through the API now for the first time (decision 2) -- it was
  // never accepted on any request body before v45 either.
  accessScope: string | null;

  // Not a @Column -- see class comment. Set by attachIsTechnician() after
  // every fetch; plain `false` default so a row that method hasn't touched
  // yet (shouldn't happen in practice) never serializes as `undefined`.
  isTechnician = false;

  // [Employee CRUD closure] The company's employee number -- lives on
  // core.employees now (idx_employees_employee_code, a unique partial
  // index -- core.users.employee_code/idx_users_employee_code are retired).
  employeeCode: number | null;

  isActive: boolean;

  // claude_prompt.txt ("Complete Ship Repair Backend Requirements"),
  // Requirement 2: "Include hourlyCostRate in the GET /team-members
  // response." Lives on core.employees.hourly_cost_rate (migration
  // 1796202000000-EmployeeHourlyCostRate) -- not a @Column here, same
  // plain-property pattern as employmentType/startDate above, composed in
  // by TeamMemberService.composeTeamMembers(). `null` means "not
  // configured for this employee" (an explicit, identifiable state, never
  // silently treated as a real rate of 0) -- see
  // technician-reports.service.ts's own DEFAULT_LABOR_RATE fallback for
  // where that distinction actually matters downstream.
  hourlyCostRate: number | null;

  // [Adapt ems-backend to the new core.users schema] external_subject --
  // new people get NULL here (nothing in the username/password login path
  // needs a value). Not part of the API response (never was).
  externalSubject: string | null;

  passwordHash: string | null;

  // Controls exactly what JSON.stringify() (and therefore Nest's default
  // response serialization) emits. See the v45 report's "exact new field
  // list" section for the full before/after -- role/status/notes/userId/
  // accessScope are gone; isActive, username and profile (renamed from
  // avatar) are new/changed.
  toJSON() {
    return {
      id: this.id,
      name: this.name,
      username: this.username,
      department: this.department,
      email: this.email,
      nickname: this.nickname,
      phone: this.phone,
      address: this.address,
      city: this.city,
      country: this.country,
      employmentType: this.employmentType,
      startDate: this.startDate,
      profile: this.profile,
      accessScope: this.accessScope,
      employeeCode: this.employeeCode,
      isTechnician: this.isTechnician,
      isActive: this.isActive,
      hourlyCostRate: this.hourlyCostRate,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
