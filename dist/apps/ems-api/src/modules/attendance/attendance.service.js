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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendanceRecordService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const attendance_record_entity_1 = require("./entities/attendance-record.entity");
const attach_user_name_util_1 = require("../../common/attach-user-name.util");
const query_attendance_dto_1 = require("./dto/query-attendance.dto");
let AttendanceRecordService = class AttendanceRecordService {
    constructor(attendanceRecordRepository) {
        this.attendanceRecordRepository = attendanceRecordRepository;
    }
    // claude_prompt.txt (v133 -- Backward-Compatible Attendance API Date
    // Filtering & Opt-in Pagination): `options` is new and entirely
    // optional -- every existing caller (AttendanceRecordController.findAll(),
    // both the elevated and non-elevated branches) keeps working by simply
    // never passing it, getting the exact same unbounded, unfiltered
    // result as before -- only the sort key changes, from `createdAt DESC`
    // to `date DESC, id DESC` (v132 §4 / this task's own §5.1 "Use date
    // DESC, id DESC ordering" -- applied unconditionally, not only to
    // filtered requests, since the one real consumer, ems-frontend's
    // AttendancePage.tsx, already re-sorts this array client-side and is
    // unaffected either way). `date` is a plain Postgres `date` column
    // (confirmed, schema_dump_33.sql) -- filtering it directly against the
    // already-validated `YYYY-MM-DD` `from`/`to` strings is a zero-ambiguity
    // Bangkok-local-calendar-date comparison, unlike hr.clock_attendance's
    // own `timestamp` column (see ClockAttendanceService below). `id` is
    // `uuid` -- not chronological, but a fully deterministic tie-breaker,
    // which is all stable pagination actually needs. `assertValidAttendanceQuery`
    // also runs here (in addition to the controller's own call before
    // authorization work) -- a second, cheap, defensive check so this
    // service does not implicitly trust every future caller to have
    // validated its own input first.
    async findAll(employeeId, options) {
        (0, query_attendance_dto_1.assertValidAttendanceQuery)(options);
        const where = {};
        if (employeeId)
            where.employeeId = employeeId;
        if (options?.from && options?.to)
            where.date = (0, typeorm_2.Between)(options.from, options.to);
        else if (options?.from)
            where.date = (0, typeorm_2.MoreThanOrEqual)(options.from);
        else if (options?.to)
            where.date = (0, typeorm_2.LessThanOrEqual)(options.to);
        const findOptions = {
            where,
            order: { date: 'DESC', id: 'DESC' },
        };
        // claude_prompt.txt (v133 §3.3): "Do not introduce unnecessary
        // findAndCount() work because the approved response does not expose a
        // total count" -- plain `.find()`, skip/take applied only when
        // `limit` was actually supplied (the critical backward-compatibility
        // rule: no `limit` means no pagination at all, not a silent default).
        if (options?.limit) {
            findOptions.take = options.limit;
            findOptions.skip = ((options.page ?? 1) - 1) * options.limit;
        }
        const rows = await this.attendanceRecordRepository.find(findOptions);
        return (0, attach_user_name_util_1.attachUserNames)(this.attendanceRecordRepository.manager, rows, (r) => r.employeeId, (r, name) => (r.employeeName = name));
    }
    async findOne(id) {
        const row = await this.attendanceRecordRepository.findOne({ where: { id } });
        if (!row)
            return null;
        const [withName] = await (0, attach_user_name_util_1.attachUserNames)(this.attendanceRecordRepository.manager, [row], (r) => r.employeeId, (r, name) => (r.employeeName = name));
        return withName;
    }
};
exports.AttendanceRecordService = AttendanceRecordService;
exports.AttendanceRecordService = AttendanceRecordService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(attendance_record_entity_1.AttendanceRecord)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], AttendanceRecordService);
