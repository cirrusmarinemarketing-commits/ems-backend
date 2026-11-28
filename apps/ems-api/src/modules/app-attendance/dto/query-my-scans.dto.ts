import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { BadRequestException } from '@nestjs/common';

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
export class QueryMyScansDto {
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
}

export type MyScansQueryOptions = Pick<QueryMyScansDto, 'from' | 'to' | 'page' | 'limit'>;

// claude_prompt.txt (v140): same two cross-field rules as
// assertValidAttendanceQuery (attendance/dto/query-attendance.dto.ts) --
// "page without limit" and "from after to" -- duplicated for the same
// reason as the DTO class above, not imported.
export function assertValidMyScansQuery(query?: MyScansQueryOptions): void {
  if (!query) return;
  if (query.page !== undefined && query.limit === undefined) {
    throw new BadRequestException('page requires limit to be specified');
  }
  if (query.from && query.to && query.from > query.to) {
    throw new BadRequestException('from must not be after to');
  }
}
