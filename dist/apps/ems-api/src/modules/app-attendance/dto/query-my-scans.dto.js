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
exports.QueryMyScansDto = void 0;
exports.assertValidMyScansQuery = assertValidMyScansQuery;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const common_1 = require("@nestjs/common");
const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
// claude_prompt.txt (v140 -- Implement Self-Service My Scans API): shape
// modeled on attendance/dto/query-attendance.dto.ts's own from/to/page/
// limit fields (same decorators, same "no class-level default on page/
// limit" rule so an explicit page=1 stays distinguishable from "nothing
// sent at all," same from>to / page-without-limit cross-field checks) --
// but deliberately NOT imported from that file: the app-attendance module
// has no existing dependency on the attendance module, and this task's
// scope is one new endpoint here, not a new cross-module coupling. This
// is a small enough amount of logic to duplicate instead, the same
// tradeoff this file's own app-attendance.service.ts already makes for
// toWindowDefs (duplicated from device-scans.service.ts rather than
// imported, to avoid touching/depending on a file this task must leave
// alone).
//
// Deliberately has NO `employeeId`/`userId` field at all -- combined with
// this backend's global `ValidationPipe({ whitelist: true,
// forbidNonWhitelisted: true })` (main.ts), a client that sends either on
// this route gets a 400 for an unrecognized property; there is no field
// for the controller to even read, let alone trust.
class QueryMyScansDto {
}
exports.QueryMyScansDto = QueryMyScansDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(DATE_PATTERN, { message: 'from must be a date in YYYY-MM-DD format' }),
    (0, class_validator_1.IsDateString)({ strict: true }, { message: 'from must be a valid calendar date' }),
    __metadata("design:type", String)
], QueryMyScansDto.prototype, "from", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(DATE_PATTERN, { message: 'to must be a date in YYYY-MM-DD format' }),
    (0, class_validator_1.IsDateString)({ strict: true }, { message: 'to must be a valid calendar date' }),
    __metadata("design:type", String)
], QueryMyScansDto.prototype, "to", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_transformer_1.Type)(() => Number),
    __metadata("design:type", Number)
], QueryMyScansDto.prototype, "page", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(200),
    (0, class_transformer_1.Type)(() => Number),
    __metadata("design:type", Number)
], QueryMyScansDto.prototype, "limit", void 0);
// claude_prompt.txt (v140): same two cross-field rules as
// assertValidAttendanceQuery (attendance/dto/query-attendance.dto.ts) --
// "page without limit" and "from after to" -- duplicated for the same
// reason as the DTO class above, not imported.
function assertValidMyScansQuery(query) {
    if (!query)
        return;
    if (query.page !== undefined && query.limit === undefined) {
        throw new common_1.BadRequestException('page requires limit to be specified');
    }
    if (query.from && query.to && query.from > query.to) {
        throw new common_1.BadRequestException('from must not be after to');
    }
}
