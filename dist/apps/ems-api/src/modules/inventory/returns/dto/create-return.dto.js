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
exports.CreateReturnDto = exports.CreateReturnLineDto = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const is_uuid_like_1 = require("../../../../common/is-uuid-like");
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: returnedBy is resolved server-side from the
// authenticated caller (ReturnsController), never trusted from the
// request body -- not a field here. Same shape as
// CreateRequisitionDto/CreateRequisitionLineDto (Round 2).
class CreateReturnLineDto {
}
exports.CreateReturnLineDto = CreateReturnLineDto;
__decorate([
    (0, is_uuid_like_1.IsUuidLike)(),
    __metadata("design:type", String)
], CreateReturnLineDto.prototype, "requisitionLineId", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.001),
    __metadata("design:type", Number)
], CreateReturnLineDto.prototype, "quantity", void 0);
class CreateReturnDto {
}
exports.CreateReturnDto = CreateReturnDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateReturnDto.prototype, "evidenceImagePath", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => CreateReturnLineDto),
    __metadata("design:type", Array)
], CreateReturnDto.prototype, "lines", void 0);
