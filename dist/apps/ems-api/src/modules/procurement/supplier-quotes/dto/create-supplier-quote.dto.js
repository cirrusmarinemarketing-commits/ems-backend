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
exports.CreateSupplierQuoteDto = exports.SupplierQuoteStatus = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../../common/is-uuid-like");
var SupplierQuoteStatus;
(function (SupplierQuoteStatus) {
    SupplierQuoteStatus["PENDING"] = "pending";
    SupplierQuoteStatus["SUBMITTED"] = "submitted";
    SupplierQuoteStatus["REVIEWED"] = "reviewed";
    SupplierQuoteStatus["AWARDED"] = "awarded";
    SupplierQuoteStatus["REJECTED"] = "rejected";
})(SupplierQuoteStatus || (exports.SupplierQuoteStatus = SupplierQuoteStatus = {}));
// subtotal/tax_amount/total are deliberately absent: subtotal is
// trigger-maintained from supplier_quote_lines, tax_amount/total are
// GENERATED columns derived from subtotal + tax_rate.
class CreateSupplierQuoteDto {
}
exports.CreateSupplierQuoteDto = CreateSupplierQuoteDto;
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "quoteRequestId", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "supplierId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEnum)(SupplierQuoteStatus),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "submittedAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "validUntil", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], CreateSupplierQuoteDto.prototype, "taxRate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateSupplierQuoteDto.prototype, "deliveryDays", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "paymentTerms", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(5),
    __metadata("design:type", Number)
], CreateSupplierQuoteDto.prototype, "rating", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "reviewNotes", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateSupplierQuoteDto.prototype, "createdBy", void 0);
