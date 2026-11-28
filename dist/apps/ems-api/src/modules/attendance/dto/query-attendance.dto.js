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
exports.QueryAttendanceDto = void 0;
exports.assertValidAttendanceQuery = assertValidAttendanceQuery;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const common_1 = require("@nestjs/common");
const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination): shared by GET /attendance and
// GET /attendance/clock, per v132's own approved "one DTO, two consumers"
// contract -- both endpoints need the exact same from/to/page/limit/
// employeeId shape. `from`/`to` reuse the same two-decorator strict-
// calendar-date pattern ResolvePendingCheckoutDto (app-attendance module)
// already established -- `@Matches` enforces the YYYY-MM-DD shape,
// `@IsDateString({ strict: true })` is the one check that actually
// rejects a calendar-invalid date like `2026-02-30` (which the regex
// alone would still accept) -- rather than device-scans' own looser,
// regex-only `QueryDeviceScansDto.from`/`to`.
//
// `page`/`limit` deliberately have NO default value on the class itself
// (unlike `QueryDeviceScansDto`'s `page = 1`/`limit = 50`): v133's own
// critical backward-compatibility rule is that a parameterless request
// must return the exact same unbounded result it always has, and `page`
// alone (no `limit`) must be rejected (400), not silently defaulted. A
// class-level default on `page` would make "the caller explicitly sent
// page=1" indistinguishable from "the caller sent nothing at all" after
// validation -- `assertValidAttendanceQuery()` below depends on that
// distinction still being observable.
class QueryAttendanceDto {
}
exports.QueryAttendanceDto = QueryAttendanceDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(DATE_PATTERN, { message: 'from must be a date in YYYY-MM-DD format' }),
    (0, class_validator_1.IsDateString)({ strict: true }, { message: 'from must be a valid calendar date' }),
    __metadata("design:type", String)
], QueryAttendanceDto.prototype, "from", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(DATE_PATTERN, { message: 'to must be a date in YYYY-MM-DD format' }),
    (0, class_validator_1.IsDateString)({ strict: true }, { message: 'to must be a valid calendar date' }),
    __metadata("design:type", String)
], QueryAttendanceDto.prototype, "to", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_transformer_1.Type)(() => Number),
    __metadata("design:type", Number)
], QueryAttendanceDto.prototype, "page", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(200),
    (0, class_transformer_1.Type)(() => Number),
    __metadata("design:type", Number)
], QueryAttendanceDto.prototype, "limit", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], QueryAttendanceDto.prototype, "employeeId", void 0);
// claude_prompt.txt (v133): the two cross-field rules neither a single
// decorator nor independent per-field validation can express -- "page
// without limit" and "from after to" both compare two fields against each
// other. Shared by both controllers (called once, at the top of each
// findAll(), before any authorization or query work) rather than
// duplicated in each. Plain string comparison for `from > to` introduces
// no new date parsing and is safe here specifically because both values
// are already-validated `YYYY-MM-DD` strings, which compare
// lexicographically identically to chronologically.
function assertValidAttendanceQuery(query) {
    if (!query)
        return;
    if (query.page !== undefined && query.limit === undefined) {
        throw new common_1.BadRequestException('page requires limit to be specified');
    }
    if (query.from && query.to && query.from > query.to) {
        throw new common_1.BadRequestException('from must not be after to');
    }
}
