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
exports.UpdateAttendanceWindowDto = void 0;
const class_validator_1 = require("class-validator");
const TIME_PATTERN = /^\d{2}:\d{2}(:\d{2})?$/;
// PATCH only -- no create/delete endpoint exists (claude_prompt.txt §5), so
// every field here is optional and code/kind/sortOrder are deliberately not
// included at all (only from_time/until_time/reference_time/grace_minutes
// are described as configurable by editing the seed rows).
class UpdateAttendanceWindowDto {
}
exports.UpdateAttendanceWindowDto = UpdateAttendanceWindowDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(TIME_PATTERN, { message: 'fromTime must be HH:mm or HH:mm:ss' }),
    __metadata("design:type", String)
], UpdateAttendanceWindowDto.prototype, "fromTime", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(TIME_PATTERN, { message: 'untilTime must be HH:mm or HH:mm:ss' }),
    __metadata("design:type", String)
], UpdateAttendanceWindowDto.prototype, "untilTime", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(TIME_PATTERN, { message: 'referenceTime must be HH:mm, HH:mm:ss, or null' }),
    __metadata("design:type", String)
], UpdateAttendanceWindowDto.prototype, "referenceTime", void 0);
__decorate([
    (0, class_validator_1.ValidateIf)((_, value) => value !== null),
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateAttendanceWindowDto.prototype, "graceMinutes", void 0);
