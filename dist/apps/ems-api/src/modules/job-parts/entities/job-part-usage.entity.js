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
exports.JobPartUsage = void 0;
const typeorm_1 = require("typeorm");
// Maps to operations.job_part_usages (v31 -- Job Parts / Work-Order-Centric
// Usage). Per-technician attribution of a SHARED job_parts row's
// quantity_used -- append-only (trg_job_part_usages_append_only rejects any
// UPDATE/DELETE), and a DB trigger rolls each inserted row into its parent
// job_parts.quantity_used/status/used_at automatically
// (operations.job_part_usages_after_insert), so this module only ever
// creates and reads rows; it never writes to job_parts directly for a use()
// action.
let JobPartUsage = class JobPartUsage {
};
exports.JobPartUsage = JobPartUsage;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], JobPartUsage.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'job_part_id', type: 'uuid' }),
    __metadata("design:type", String)
], JobPartUsage.prototype, "jobPartId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], JobPartUsage.prototype, "teamMemberId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 }),
    __metadata("design:type", String)
], JobPartUsage.prototype, "quantity", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'notes', type: 'text', nullable: true }),
    __metadata("design:type", String)
], JobPartUsage.prototype, "notes", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'occurred_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], JobPartUsage.prototype, "occurredAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], JobPartUsage.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], JobPartUsage.prototype, "createdBy", void 0);
exports.JobPartUsage = JobPartUsage = __decorate([
    (0, typeorm_1.Entity)({ name: 'job_part_usages', schema: 'operations' })
], JobPartUsage);
