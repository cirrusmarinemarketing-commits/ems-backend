import { IsOptional, IsString } from 'class-validator';

// Only notes are editable after the fact -- check-in/check-out times and the
// work target move only through the checkIn/checkOut actions, never a raw
// PATCH (mirrors the reasoning already applied to work_assignments).
export class UpdateWorkSessionDto {
  @IsOptional()
  @IsString()
  notes?: string;
}
