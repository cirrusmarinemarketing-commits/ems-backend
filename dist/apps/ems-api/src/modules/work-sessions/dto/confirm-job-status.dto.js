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
exports.ConfirmJobStatusDto = void 0;
const class_validator_1 = require("class-validator");
const check_out_dto_1 = require("./check-out.dto");
// [Technician two-layer check-in flow audit/fix] Separate step after
// check-out, per the new target flow -- check-out itself no longer
// carries a job status (see CheckOutDto). Required here (not optional):
// this endpoint's only purpose is to set it.
class ConfirmJobStatusDto {
}
exports.ConfirmJobStatusDto = ConfirmJobStatusDto;
__decorate([
    (0, class_validator_1.IsEnum)(check_out_dto_1.JobStatusOutcome),
    __metadata("design:type", String)
], ConfirmJobStatusDto.prototype, "jobStatus", void 0);
