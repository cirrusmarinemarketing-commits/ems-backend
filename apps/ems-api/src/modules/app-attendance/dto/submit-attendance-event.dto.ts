import { IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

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
export class SubmitAttendanceEventDto {
  @IsUUID()
  clientRequestId: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  accuracy?: number;

  // No exact existing length-limit precedent for a storage key specifically
  // (CreateClockEventDto's own selfieStorageKey has none at all) -- 500
  // chosen as a generous bound for a storage path/key, not free text.
  @IsOptional()
  @IsString()
  @MaxLength(500)
  selfieStorageKey?: string;

  // Matches the existing @MaxLength(1000) convention already used for a
  // free-text field elsewhere in this codebase
  // (modules/departments/dto/transfer-user-department.dto.ts).
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
