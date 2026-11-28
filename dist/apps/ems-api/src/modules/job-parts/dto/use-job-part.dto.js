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
exports.UseJobPartDto = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
// Also a delta, same reasoning as IssueJobPartDto -- supports partial usage
// recorded across multiple calls as the job progresses.
//
// [Job Parts / Work-Order-Centric Usage, v31] teamMemberId/createdBy are
// now required -- "the fundamental rule... Technician-specific usage
// attribution is useful for audit/history." Each use() call now inserts a
// row into operations.job_part_usages (JobPartService.use()) rather than
// updating job_parts.quantity_used directly, so who performed it is no
// longer optional metadata -- it's the row's own identity. Multiple
// technicians calling use() against the SAME job_parts id (the shared,
// Work-Order-scoped line) is the intended, correct usage -- each call adds
// its own attributed row; the parent's quantity_used total is still kept
// in sync automatically by a DB trigger, unchanged in spirit from before.
class UseJobPartDto {
}
exports.UseJobPartDto = UseJobPartDto;
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.001),
    __metadata("design:type", Number)
], UseJobPartDto.prototype, "quantity", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UseJobPartDto.prototype, "teamMemberId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UseJobPartDto.prototype, "notes", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], UseJobPartDto.prototype, "createdBy", void 0);
