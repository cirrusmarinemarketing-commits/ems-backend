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
exports.IssueJobPartDto = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
// quantity is a DELTA -- "issue this many more right now", not the running
// total. The service adds it to whatever's already been issued, so calling
// this twice (e.g. 6 now, 4 later because the first batch wasn't enough) is
// exactly the "top-up issuance against the same line" the design supports
// (INVENTORY_PARTS_PROPOSAL.md §4) -- the DB's chk_job_parts_issued_within_
// requested still caps the running total at quantity_requested regardless of
// how many separate issue calls got you there.
//
// [v64 — Job Parts Stock Integration] warehouseId is optional here at the
// DTO/wire-format level -- whether it's actually required depends on
// whether this Job Part is catalog-linked (JobPartService.issue()
// enforces that, since it needs the row's own itemId to decide, which the
// DTO layer can't see). A custom (non-catalog) Job Part never needs one.
// A catalog-linked one already issued from a warehouse doesn't need it
// repeated on a top-up call either -- the service reuses the stored value
// and only requires this field on the FIRST issuance.
class IssueJobPartDto {
}
exports.IssueJobPartDto = IssueJobPartDto;
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.001),
    __metadata("design:type", Number)
], IssueJobPartDto.prototype, "quantity", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], IssueJobPartDto.prototype, "issuedBy", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], IssueJobPartDto.prototype, "warehouseId", void 0);
