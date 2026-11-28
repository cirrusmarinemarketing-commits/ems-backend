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
exports.Interaction = void 0;
const typeorm_1 = require("typeorm");
// Maps to crm.interactions in database/schema.sql. Every INSERT/UPDATE/DELETE
// here re-fires crm.recompute_client_contact_dates (AFTER trigger), keeping
// crm.clients.last_contact_date/next_follow_up_date correct regardless of
// insertion order -- see clients/entities/client.entity.ts.
let Interaction = class Interaction {
};
exports.Interaction = Interaction;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], Interaction.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'client_id', type: 'uuid' }),
    __metadata("design:type", String)
], Interaction.prototype, "clientId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'contact_id', type: 'uuid', nullable: true }),
    __metadata("design:type", String)
], Interaction.prototype, "contactId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'type', type: 'varchar' }),
    __metadata("design:type", String)
], Interaction.prototype, "type", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'occurred_on', type: 'date' }),
    __metadata("design:type", String)
], Interaction.prototype, "occurredOn", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'summary', type: 'text' }),
    __metadata("design:type", String)
], Interaction.prototype, "summary", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'outcome', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Interaction.prototype, "outcome", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'next_action', type: 'text', nullable: true }),
    __metadata("design:type", String)
], Interaction.prototype, "nextAction", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'next_action_date', type: 'date', nullable: true }),
    __metadata("design:type", String)
], Interaction.prototype, "nextActionDate", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Interaction.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ name: 'updated_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], Interaction.prototype, "updatedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], Interaction.prototype, "createdBy", void 0);
exports.Interaction = Interaction = __decorate([
    (0, typeorm_1.Entity)({ name: 'interactions', schema: 'crm' })
], Interaction);
