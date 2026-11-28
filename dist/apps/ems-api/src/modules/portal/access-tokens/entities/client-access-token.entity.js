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
exports.ClientAccessToken = void 0;
const typeorm_1 = require("typeorm");
// Maps to portal.client_access_tokens in database/schema.sql. created_by is
// the staff member who generated the link, NOT the client -- no client
// identity/login exists on this platform (DATABASE_V3.md §1.3). view_count/
// last_viewed_at are plain counters this app does not increment -- they are
// meant to be updated by the client-facing portal view itself, which is a
// separate, not-yet-built feature; generating/listing/revoking tokens here
// is the staff-side half only.
let ClientAccessToken = class ClientAccessToken {
};
exports.ClientAccessToken = ClientAccessToken;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ClientAccessToken.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ClientAccessToken.prototype, "clientId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'token', type: 'text' }),
    __metadata("design:type", String)
], ClientAccessToken.prototype, "token", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'label', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ClientAccessToken.prototype, "label", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'is_active', type: 'boolean' }),
    __metadata("design:type", Boolean)
], ClientAccessToken.prototype, "isActive", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'expires_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ClientAccessToken.prototype, "expiresAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'view_count', type: 'int' }),
    __metadata("design:type", Number)
], ClientAccessToken.prototype, "viewCount", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'last_viewed_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], ClientAccessToken.prototype, "lastViewedAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ClientAccessToken.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ClientAccessToken.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], ClientAccessToken.prototype, "createdBy", void 0);
exports.ClientAccessToken = ClientAccessToken = __decorate([
    (0, typeorm_1.Entity)({ name: 'client_access_tokens', schema: 'portal' })
], ClientAccessToken);
