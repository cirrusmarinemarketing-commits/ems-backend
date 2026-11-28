"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamMember = void 0;
const typeorm_1 = require("typeorm");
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
let TeamMember = class TeamMember {
    constructor() {
        // Not a @Column -- see class comment. Set by attachIsTechnician() after
        // every fetch; plain `false` default so a row that method hasn't touched
        // yet (shouldn't happen in practice) never serializes as `undefined`.
        this.isTechnician = false;
    }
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
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        };
    }
};
exports.TeamMember = TeamMember;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], TeamMember.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'name', type: 'text' }),
    __metadata("design:type", String)
], TeamMember.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'profile', type: 'text', nullable: true }),
    __metadata("design:type", String)
], TeamMember.prototype, "profile", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'department_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], TeamMember.prototype, "departmentId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TeamMember.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], TeamMember.prototype, "updatedAt", void 0);
exports.TeamMember = TeamMember = __decorate([
    (0, typeorm_1.Entity)({ name: 'users', schema: 'core' })
], TeamMember);
