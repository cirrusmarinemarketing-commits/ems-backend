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
exports.ClientFeedback = void 0;
const typeorm_1 = require("typeorm");
// Maps to portal.client_feedback in database/schema.sql. Append-only in
// practice -- no update/delete mutation exists for feedback in the old
// system either (DATABASE_V3.md), not a DB-enforced trigger, so this app
// simply never exposes a PATCH/DELETE for it (see feedback.controller.ts).
let ClientFeedback = class ClientFeedback {
};
exports.ClientFeedback = ClientFeedback;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], ClientFeedback.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'access_token_id', type: 'uuid' }),
    __metadata("design:type", String)
], ClientFeedback.prototype, "accessTokenId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], ClientFeedback.prototype, "clientId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'message', type: 'text' }),
    __metadata("design:type", String)
], ClientFeedback.prototype, "message", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'rating', type: 'smallint', nullable: true }),
    __metadata("design:type", Number)
], ClientFeedback.prototype, "rating", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sender_name', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ClientFeedback.prototype, "senderName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'sender_email', type: 'text', nullable: true }),
    __metadata("design:type", String)
], ClientFeedback.prototype, "senderEmail", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], ClientFeedback.prototype, "createdAt", void 0);
exports.ClientFeedback = ClientFeedback = __decorate([
    (0, typeorm_1.Entity)({ name: 'client_feedback', schema: 'portal' })
], ClientFeedback);
