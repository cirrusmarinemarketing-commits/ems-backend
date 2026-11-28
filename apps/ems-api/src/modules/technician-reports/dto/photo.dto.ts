import { IsOptional, IsString } from 'class-validator';

// operations.technician_reports.photos is a plain jsonb array -- no DB-side
// shape validation exists beyond "is an array", so this is the only place
// {url, caption} is actually enforced.
export class PhotoDto {
  @IsString()
  url: string;

  @IsOptional()
  @IsString()
  caption?: string;
}
