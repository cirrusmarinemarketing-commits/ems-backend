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
exports.WorkSessionSegment = void 0;
const typeorm_1 = require("typeorm");
// Maps to hr.work_session_segments in database/schema_dump_46(with_data).sql
// (claude_prompt.txt -- technician two-layer check-in flow audit/fix).
// Already applied directly to the live v46 database -- no migration file
// in this repo creates this table or the hr.work_segment_type enum (see
// that round's report). segment_type is a native Postgres enum in the
// database; mapped as varchar here, same convention as every other native
// enum column in this codebase (synchronize is permanently false, so the
// database enforces the real constraint, not TypeORM).
// idx_segments_one_open_per_session (a partial unique index on
// work_session_id WHERE ended_at IS NULL) is the real authority for "at
// most one open segment per session" -- not enforced here, only relied on.
let WorkSessionSegment = class WorkSessionSegment {
};
exports.WorkSessionSegment = WorkSessionSegment;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], WorkSessionSegment.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'work_session_id', type: 'uuid' }),
    __metadata("design:type", String)
], WorkSessionSegment.prototype, "workSessionId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'uuid' }),
    __metadata("design:type", String)
], WorkSessionSegment.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'segment_type', type: 'varchar' }),
    __metadata("design:type", String)
], WorkSessionSegment.prototype, "segmentType", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'started_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkSessionSegment.prototype, "startedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'ended_at', type: 'timestamptz', nullable: true }),
    __metadata("design:type", Date)
], WorkSessionSegment.prototype, "endedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'duration_minutes', type: 'numeric', precision: 8, scale: 2, nullable: true }),
    __metadata("design:type", String)
], WorkSessionSegment.prototype, "durationMinutes", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ name: 'created_at', type: 'timestamptz' }),
    __metadata("design:type", Date)
], WorkSessionSegment.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by', type: 'uuid' }),
    __metadata("design:type", String)
], WorkSessionSegment.prototype, "createdBy", void 0);
exports.WorkSessionSegment = WorkSessionSegment = __decorate([
    (0, typeorm_1.Entity)({ name: 'work_session_segments', schema: 'hr' })
], WorkSessionSegment);
