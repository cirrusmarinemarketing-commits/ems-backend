import { IsInt, IsOptional, IsString } from 'class-validator';

export class UpdateWorkTypeDto {
  @IsOptional()
  @IsInt()
  code?: number;

  @IsOptional()
  @IsString()
  name?: string;
}
