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
exports.CreateJobPartDto = exports.JobPartSource = void 0;
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../common/is-uuid-like");
var JobPartSource;
(function (JobPartSource) {
    JobPartSource["PLANNED"] = "planned";
    JobPartSource["ADDITIONAL"] = "additional";
})(JobPartSource || (exports.JobPartSource = JobPartSource = {}));
// Status is deliberately NOT a field here -- the service derives the initial
// status from `source` (planned -> 'planned', additional -> 'requested'),
// matching the only two states the DB's insert-boundary trigger allows a new
// row to start in (operations.enforce_job_part_insert_status). No point
// duplicating that decision in two places.
//
// partName/unit/unitCost/unitSellPrice are optional here: if itemId is given
// and any of them are omitted, the service snapshots them from the catalog
// item (INVENTORY_PARTS_PROPOSAL.md §6). If itemId is omitted (a one-off,
// non-catalog part), all four become required -- enforced in the service,
// since class-validator can't easily express "required unless itemId is set"
// without a custom validator, and the friendly error is worth writing by hand.
class CreateJobPartDto {
}
exports.CreateJobPartDto = CreateJobPartDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "workOrderId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "technicianReportId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "workSessionId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "itemId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "warehouseId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "partName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "partNo", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "unit", void 0);
__decorate([
    (0, class_validator_1.IsEnum)(JobPartSource),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "source", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateJobPartDto.prototype, "quantityPlanned", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateJobPartDto.prototype, "quantityRequested", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateJobPartDto.prototype, "unitCost", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateJobPartDto.prototype, "unitSellPrice", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "requestedBy", void 0);
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateJobPartDto.prototype, "createdBy", void 0);
