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
exports.CreateClockEventDto = void 0;
const class_validator_1 = require("class-validator");
// Shared shape for both check-in and check-out -- which action it records
// is determined by which endpoint it's posted to
// (POST /attendance/clock/check-in vs /check-out), not a field on the body.
// `timestamp` is deliberately absent: every event is stamped `now()` by the
// server (a real, server-trusted attendance log can't take a client-supplied
// time).
//
// [Actor-trust fix] employeeId/employeeName/createdBy used to be
// client-supplied fields here -- any authenticated caller could clock in/
// out AS SOMEONE ELSE simply by naming a different employeeId in the body
// (v82's audit flagged this, unfixed at the time). Removed entirely, not
// kept-but-ignored: ClockAttendanceController now resolves all three
// server-side from the authenticated caller (hr.team_members row linked to
// req.user.id, same lookup TechnicianReportController/JobPartController
// already use) and passes them into ClockAttendanceService.clockIn()/
// clockOut() as explicit parameters, not as part of this DTO. Confirmed
// live (grep across ems-frontend) that no existing UI flow ever clocks in/
// out on another employee's behalf -- MyWorkPage.tsx's AttendanceClockCard
// is the only caller, and it always passes the current user's own
// hr.team_members id. Chose the simple "always self" design over an
// optional permission-gated override field for exactly that reason: there
// is no real "office admin corrects a missed punch on someone else's
// behalf" flow anywhere in this codebase today to preserve, so adding an
// override would be speculative surface with nothing exercising it. If
// that need arises later it should be a new, explicit, separately-audited
// capability -- not a body field silently trusted by default.
class CreateClockEventDto {
}
exports.CreateClockEventDto = CreateClockEventDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], CreateClockEventDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], CreateClockEventDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], CreateClockEventDto.prototype, "accuracy", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateClockEventDto.prototype, "selfieStorageKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateClockEventDto.prototype, "notes", void 0);
