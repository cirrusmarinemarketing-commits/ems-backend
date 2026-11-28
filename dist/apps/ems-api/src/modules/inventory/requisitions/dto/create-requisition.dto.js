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
exports.CreateRequisitionDto = exports.CreateRequisitionLineDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../../common/is-uuid-like");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 4: requestedBy is resolved server-side from the
// authenticated caller (RequisitionsController), never trusted from the
// request body -- not a field here. No requisitionNo/warehouseId/lotId --
// the new design has no requisition number and no warehouse/lot choice
// at request time (lot is picked by FIFO automatically); no
// unitPriceSnapshot field either -- the service reads the part's current
// master price itself at creation time, it is never client-supplied.
class CreateRequisitionLineDto {
}
exports.CreateRequisitionLineDto = CreateRequisitionLineDto;
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateRequisitionLineDto.prototype, "partId", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.001),
    __metadata("design:type", Number)
], CreateRequisitionLineDto.prototype, "quantity", void 0);
class CreateRequisitionDto {
}
exports.CreateRequisitionDto = CreateRequisitionDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateRequisitionDto.prototype, "evidenceImagePath", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => CreateRequisitionLineDto),
    __metadata("design:type", Array)
], CreateRequisitionDto.prototype, "lines", void 0);
