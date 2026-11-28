import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { BadRequestException } from '@nestjs/common';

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
export class QueryAttendanceDto {
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'from must be a date in YYYY-MM-DD format' })
  @IsDateString({ strict: true }, { message: 'from must be a valid calendar date' })
  from?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: 'to must be a date in YYYY-MM-DD format' })
  @IsDateString({ strict: true }, { message: 'to must be a valid calendar date' })
  to?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsString()
  employeeId?: string;
}

// The subset AttendanceRecordService/ClockAttendanceService actually need
// for querying -- `employeeId` is resolved and passed separately by each
// controller (the existing ownership-check pattern, untouched by this
// task), never read directly off the DTO by a service.
export type AttendanceQueryOptions = Pick<QueryAttendanceDto, 'from' | 'to' | 'page' | 'limit'>;

// claude_prompt.txt (v133): the two cross-field rules neither a single
// decorator nor independent per-field validation can express -- "page
// without limit" and "from after to" both compare two fields against each
// other. Shared by both controllers (called once, at the top of each
// findAll(), before any authorization or query work) rather than
// duplicated in each. Plain string comparison for `from > to` introduces
// no new date parsing and is safe here specifically because both values
// are already-validated `YYYY-MM-DD` strings, which compare
// lexicographically identically to chronologically.
export function assertValidAttendanceQuery(query?: AttendanceQueryOptions): void {
  if (!query) return;
  if (query.page !== undefined && query.limit === undefined) {
    throw new BadRequestException('page requires limit to be specified');
  }
  if (query.from && query.to && query.from > query.to) {
    throw new BadRequestException('from must not be after to');
  }
}
