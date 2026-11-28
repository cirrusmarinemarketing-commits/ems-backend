"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const class_validator_1 = require("class-validator");
const common_1 = require("@nestjs/common");
const query_attendance_dto_1 = require("./query-attendance.dto");
// claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
// Filtering & Opt-in Pagination §6.1): same pattern
// team-members.service.spec.ts's own "CreateTeamMemberDto validation"
// tests already use -- `Object.assign(new Dto(), {...})` + `validate()`,
// not `plainToInstance` (the `@Type(() => Number)` transform step is a
// ValidationPipe/plainToInstance concern, not exercised by `validate()`
// on a directly-constructed instance; `page`/`limit` below are assigned
// as real numbers, matching how they'd arrive post-transform).
function dto(fields) {
    return Object.assign(new query_attendance_dto_1.QueryAttendanceDto(), fields);
}
(0, node_test_1.test)('QueryAttendanceDto: valid from and to pass', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ from: '2026-11-01', to: '2026-11-30' }));
    strict_1.default.deepEqual(errors, []);
});
(0, node_test_1.test)('QueryAttendanceDto: only from is valid', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ from: '2026-11-01' }));
    strict_1.default.deepEqual(errors, []);
});
(0, node_test_1.test)('QueryAttendanceDto: only to is valid', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ to: '2026-11-30' }));
    strict_1.default.deepEqual(errors, []);
});
(0, node_test_1.test)('QueryAttendanceDto: invalid date format is rejected', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ from: '01-11-2026' }));
    strict_1.default.ok(errors.some((e) => e.property === 'from'));
});
(0, node_test_1.test)('QueryAttendanceDto: calendar-invalid date (2026-02-30) is rejected, not just regex-accepted', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ from: '2026-02-30' }));
    strict_1.default.ok(errors.some((e) => e.property === 'from'));
});
(0, node_test_1.test)('QueryAttendanceDto: page zero or negative is rejected', async () => {
    strict_1.default.ok((await (0, class_validator_1.validate)(dto({ page: 0, limit: 50 }))).some((e) => e.property === 'page'));
    strict_1.default.ok((await (0, class_validator_1.validate)(dto({ page: -1, limit: 50 }))).some((e) => e.property === 'page'));
});
(0, node_test_1.test)('QueryAttendanceDto: non-integer page is rejected', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ page: 1.5, limit: 50 }));
    strict_1.default.ok(errors.some((e) => e.property === 'page'));
});
(0, node_test_1.test)('QueryAttendanceDto: limit zero is rejected', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ limit: 0 }));
    strict_1.default.ok(errors.some((e) => e.property === 'limit'));
});
(0, node_test_1.test)('QueryAttendanceDto: limit above 200 is rejected', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ limit: 201 }));
    strict_1.default.ok(errors.some((e) => e.property === 'limit'));
});
(0, node_test_1.test)('QueryAttendanceDto: limit of exactly 200 is valid', async () => {
    const errors = await (0, class_validator_1.validate)(dto({ limit: 200 }));
    strict_1.default.deepEqual(errors.filter((e) => e.property === 'limit'), []);
});
// --- assertValidAttendanceQuery: the cross-field rules no single
// decorator can express ---
(0, node_test_1.test)('assertValidAttendanceQuery: page without limit is rejected (400)', () => {
    strict_1.default.throws(() => (0, query_attendance_dto_1.assertValidAttendanceQuery)(dto({ page: 2 })), common_1.BadRequestException);
});
(0, node_test_1.test)('assertValidAttendanceQuery: limit without page is accepted (no throw)', () => {
    strict_1.default.doesNotThrow(() => (0, query_attendance_dto_1.assertValidAttendanceQuery)(dto({ limit: 50 })));
});
(0, node_test_1.test)('assertValidAttendanceQuery: page and limit together are accepted', () => {
    strict_1.default.doesNotThrow(() => (0, query_attendance_dto_1.assertValidAttendanceQuery)(dto({ page: 2, limit: 50 })));
});
(0, node_test_1.test)('assertValidAttendanceQuery: no parameters at all are accepted (preserves unbounded behavior)', () => {
    strict_1.default.doesNotThrow(() => (0, query_attendance_dto_1.assertValidAttendanceQuery)(dto({})));
});
(0, node_test_1.test)('assertValidAttendanceQuery: a reversed date range (from > to) is rejected (400), not silently empty', () => {
    strict_1.default.throws(() => (0, query_attendance_dto_1.assertValidAttendanceQuery)(dto({ from: '2026-11-30', to: '2026-11-01' })), common_1.BadRequestException);
});
(0, node_test_1.test)('assertValidAttendanceQuery: from equal to to is accepted (a valid single-day range)', () => {
    strict_1.default.doesNotThrow(() => (0, query_attendance_dto_1.assertValidAttendanceQuery)(dto({ from: '2026-11-15', to: '2026-11-15' })));
});
