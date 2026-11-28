"use strict";
// import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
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
exports.User = void 0;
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
const typeorm_1 = require("typeorm");
// claude_prompt.txt ("update the backend code so it matches this schema"):
// is_active, access_scope and sessions_invalidated_at moved to
// core.user_accounts (see UserAccount entity) -- no longer real columns
// on core.users, so they are not @Column-mapped here any more.
// isActive/accessScope stay as plain (non-@Column) properties, same as
// isTechnician on TeamMember.entity.ts, so UserAccessService's existing
// API response shape (which already included both) is unchanged --
// UserAccessService populates them from UserAccount after fetching.
let User = class User {
};
exports.User = User;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], User.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'department_id',
        type: 'uuid',
        nullable: true,
    }),
    __metadata("design:type", String)
], User.prototype, "departmentId", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({
        name: 'created_at',
        type: 'timestamptz',
    }),
    __metadata("design:type", Date)
], User.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({
        name: 'updated_at',
        type: 'timestamptz',
    }),
    __metadata("design:type", Date)
], User.prototype, "updatedAt", void 0);
exports.User = User = __decorate([
    (0, typeorm_1.Entity)({ name: 'users', schema: 'core' })
], User);
