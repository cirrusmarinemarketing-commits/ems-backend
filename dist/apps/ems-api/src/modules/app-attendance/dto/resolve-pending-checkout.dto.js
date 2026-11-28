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
exports.ResolvePendingCheckoutDto = void 0;
const class_validator_1 = require("class-validator");
// claude_prompt.txt (v111 -- Phase 2 Implementation: Backend Pending
// Checkout Resolution): deliberately minimal -- only the client-generated
// idempotency key (same role as SubmitAttendanceEventDto's own field) and
// one confirmation hint naming which pending work date the client believes
// it is resolving. `workDate` is never trusted as authoritative -- the
// server independently recomputes the oldest pending work date itself and
// rejects the request if this does not match (v109 decision #5).
//
// No GPS, selfie, notes, identity, device, timestamp, window, or
// attendance-calculation field is accepted here -- v111's own API section
// explicitly excludes them for this endpoint, unlike
// SubmitAttendanceEventDto's optional metadata fields. The global
// ValidationPipe's `whitelist: true`/`forbidNonWhitelisted: true`
// (main.ts, unchanged) rejects any other request body field outright
// before this DTO's own validators even run.
class ResolvePendingCheckoutDto {
}
exports.ResolvePendingCheckoutDto = ResolvePendingCheckoutDto;
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], ResolvePendingCheckoutDto.prototype, "clientRequestId", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, {
        message: 'workDate must be a date string in YYYY-MM-DD format',
    }),
    (0, class_validator_1.IsDateString)({ strict: true }),
    __metadata("design:type", String)
], ResolvePendingCheckoutDto.prototype, "workDate", void 0);
