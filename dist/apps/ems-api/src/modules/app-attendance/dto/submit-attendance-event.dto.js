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
exports.SubmitAttendanceEventDto = void 0;
const class_validator_1 = require("class-validator");
// claude_prompt.txt (v84 -- App Attendance Backend Implementation):
// mirrors CreateClockEventDto's existing shape (../attendance/clock/dto/
// create-clock-event.dto.ts) for the optional metadata fields -- same
// validators, same latitude/longitude/accuracy ranges -- plus the one new
// required field this phase introduces. No authoritative or calculated
// attendance field (user identity, employee code, device id, machine
// number, source, timestamp, work date, window code, counted status,
// not-counted reason, attendance flag, or late/early-leave minutes) is
// ever accepted here; every one of those is server-generated in
// AppAttendanceService. The global ValidationPipe's `whitelist: true` /
// `forbidNonWhitelisted: true` (main.ts, unchanged) rejects any request
// body field not declared on this class outright, before this DTO's own
// per-field validators even run.
class SubmitAttendanceEventDto {
}
exports.SubmitAttendanceEventDto = SubmitAttendanceEventDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], SubmitAttendanceEventDto.prototype, "clientRequestId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], SubmitAttendanceEventDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], SubmitAttendanceEventDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], SubmitAttendanceEventDto.prototype, "accuracy", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], SubmitAttendanceEventDto.prototype, "selfieStorageKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], SubmitAttendanceEventDto.prototype, "notes", void 0);
