import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export class CreateWorkProgressUpdateDto {
  @IsUuidLike()
  teamMemberId: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;

  @IsOptional()
  @IsUuidLike()
  scheduledJobId?: string;

  @IsOptional()
  @IsUuidLike()
  taskId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  progressPercent?: number;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsUuidLike()
  createdBy: string;
}
