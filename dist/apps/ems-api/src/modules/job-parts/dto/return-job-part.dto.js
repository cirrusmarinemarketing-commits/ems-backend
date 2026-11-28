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
exports.ReturnJobPartDto = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
// Also a delta -- supports partial returns recorded across multiple calls.
// issuedBy, if given, updates the line's issued_by to whoever is processing
// THIS return -- that column doubles as "the Store staff operating the
// current stock transaction" (same role tool_checkouts.issued_by_id plays),
// not strictly "who originally issued it".
//
// [v64 — Job Parts Stock Integration] warehouseId is optional and normally
// unused: JobPartService.return() reuses the Job Part's own stored
// warehouseId (set at Issue time) automatically, never asking the caller
// to pick again. It's only actually consulted for a legacy row with no
// recorded warehouse (issued before this column existed) -- in that one
// case the service requires it, since the system genuinely doesn't know
// the real warehouse and must not guess one.
class ReturnJobPartDto {
}
exports.ReturnJobPartDto = ReturnJobPartDto;
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.001),
    __metadata("design:type", Number)
], ReturnJobPartDto.prototype, "quantity", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], ReturnJobPartDto.prototype, "issuedBy", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], ReturnJobPartDto.prototype, "warehouseId", void 0);
