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
exports.UserInvite = void 0;
const typeorm_1 = require("typeorm");
// Maps to core.user_invites in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
let UserInvite = class UserInvite {
};
exports.UserInvite = UserInvite;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], UserInvite.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'email', type: 'text' }),
    __metadata("design:type", String)
], UserInvite.prototype, "email", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'role_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], UserInvite.prototype, "roleId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'token', type: 'text' }),
    __metadata("design:type", String)
], UserInvite.prototype, "token", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'status', type: 'varchar' }),
    __metadata("design:type", String)
], UserInvite.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'invited_by', type: 'uuid' }),
    __metadata("design:type", String)
], UserInvite.prototype, "invitedBy", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'accepted_user_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], UserInvite.prototype, "acceptedUserId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], UserInvite.prototype, "expiresAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], UserInvite.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], UserInvite.prototype, "updatedAt", void 0);
exports.UserInvite = UserInvite = __decorate([
    (0, typeorm_1.Entity)({ name: 'user_invites', schema: 'core' })
], UserInvite);
