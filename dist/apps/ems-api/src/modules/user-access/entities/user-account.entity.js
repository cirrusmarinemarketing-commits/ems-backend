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
exports.UserAccount = void 0;
const typeorm_1 = require("typeorm");
let UserAccount = class UserAccount {
};
exports.UserAccount = UserAccount;
__decorate([
    (0, typeorm_1.PrimaryColumn)({
        name: 'user_id',
        type: 'uuid',
    }),
    __metadata("design:type", String)
], UserAccount.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'username',
        type: 'text',
    }),
    __metadata("design:type", String)
], UserAccount.prototype, "username", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'password_hash',
        type: 'text',
        nullable: true,
        select: false,
    }),
    __metadata("design:type", String)
], UserAccount.prototype, "passwordHash", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'external_subject',
        type: 'text',
        nullable: true,
    }),
    __metadata("design:type", String)
], UserAccount.prototype, "externalSubject", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'last_login_at',
        type: 'timestamptz',
        nullable: true,
    }),
    __metadata("design:type", Date)
], UserAccount.prototype, "lastLoginAt", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'is_active',
        type: 'boolean',
        default: true,
    }),
    __metadata("design:type", Boolean)
], UserAccount.prototype, "isActive", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'access_scope',
        type: 'varchar',
        nullable: true,
    }),
    __metadata("design:type", String)
], UserAccount.prototype, "accessScope", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'sessions_invalidated_at',
        type: 'timestamptz',
        nullable: true,
    }),
    __metadata("design:type", Date)
], UserAccount.prototype, "sessionsInvalidatedAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({
        name: 'created_at',
        type: 'timestamptz',
    }),
    __metadata("design:type", Date)
], UserAccount.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({
        name: 'updated_at',
        type: 'timestamptz',
    }),
    __metadata("design:type", Date)
], UserAccount.prototype, "updatedAt", void 0);
exports.UserAccount = UserAccount = __decorate([
    (0, typeorm_1.Entity)({ name: 'user_accounts', schema: 'core' })
], UserAccount);
