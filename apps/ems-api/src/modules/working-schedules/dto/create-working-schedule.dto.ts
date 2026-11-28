import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

const TIME_SHAPE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export class CreateWorkingScheduleDto {
  @IsUuidLike()
  employeeId: string;

  @IsInt()
  @Min(1)
  @Max(7)
  workingDaysPerWeek: number;

  @IsNumber()
  @Min(0.01)
  @Max(24)
  hoursPerDay: number;

  // [§33] Optional -- without these, payroll's expected-hours ratio still
  // works, but the attendance log can't compute late/early/OT for this
  // employee (see WorkingScheduleService/ClockAttendanceService).
  @IsOptional()
  @Matches(TIME_SHAPE, { message: 'startTime must be HH:mm or HH:mm:ss' })
  startTime?: string;

  @IsOptional()
  @Matches(TIME_SHAPE, { message: 'endTime must be HH:mm or HH:mm:ss' })
  endTime?: string;

  @IsDateString()
  effectiveDate: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
