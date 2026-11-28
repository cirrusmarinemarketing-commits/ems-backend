import { IsInt, IsOptional, IsString, Matches, Min, ValidateIf } from 'class-validator';

const TIME_PATTERN = /^\d{2}:\d{2}(:\d{2})?$/;

// PATCH only -- no create/delete endpoint exists (claude_prompt.txt §5), so
// every field here is optional and code/kind/sortOrder are deliberately not
// included at all (only from_time/until_time/reference_time/grace_minutes
// are described as configurable by editing the seed rows).
export class UpdateAttendanceWindowDto {
  @IsOptional()
  @IsString()
  @Matches(TIME_PATTERN, { message: 'fromTime must be HH:mm or HH:mm:ss' })
  fromTime?: string;

  @IsOptional()
  @IsString()
  @Matches(TIME_PATTERN, { message: 'untilTime must be HH:mm or HH:mm:ss' })
  untilTime?: string;

  // Explicit null clears the reference time (no lateness/early-leave
  // computed for that window) -- undefined means "leave unchanged".
  @ValidateIf((_, value) => value !== null)
  @IsOptional()
  @IsString()
  @Matches(TIME_PATTERN, { message: 'referenceTime must be HH:mm, HH:mm:ss, or null' })
  referenceTime?: string | null;

  @ValidateIf((_, value) => value !== null)
  @IsOptional()
  @IsInt()
  @Min(0)
  graceMinutes?: number | null;
}
