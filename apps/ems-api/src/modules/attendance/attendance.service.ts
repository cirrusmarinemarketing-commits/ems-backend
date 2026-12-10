import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, FindManyOptions, FindOptionsWhere, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { attachUserNames } from '../../common/attach-user-name.util';
import { AttendanceQueryOptions, assertValidAttendanceQuery } from './dto/query-attendance.dto';

@Injectable()
export class AttendanceRecordService {
  constructor(
    @InjectRepository(AttendanceRecord)
    private readonly attendanceRecordRepository: Repository<AttendanceRecord>,
  ) {}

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
  async findAll(employeeId?: string, options?: AttendanceQueryOptions): Promise<AttendanceRecord[]> {
    assertValidAttendanceQuery(options);
    const where: FindOptionsWhere<AttendanceRecord> = {};
    if (employeeId) where.employeeId = employeeId;
    if (options?.from && options?.to) where.date = Between(options.from, options.to);
    else if (options?.from) where.date = MoreThanOrEqual(options.from);
    else if (options?.to) where.date = LessThanOrEqual(options.to);

    const findOptions: FindManyOptions<AttendanceRecord> = {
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
    return attachUserNames(
      this.attendanceRecordRepository.manager,
      rows,
      (r) => r.employeeId,
      (r, name) => (r.employeeName = name as string),
      (r, nickname) => (r.employeeNickname = nickname),
    );
  }

  async findOne(id: string): Promise<AttendanceRecord | null> {
    const row = await this.attendanceRecordRepository.findOne({ where: { id } });
    if (!row) return null;
    const [withName] = await attachUserNames(
      this.attendanceRecordRepository.manager,
      [row],
      (r) => r.employeeId,
      (r, name) => (r.employeeName = name as string),
      (r, nickname) => (r.employeeNickname = nickname),
    );
    return withName;
  }
}
