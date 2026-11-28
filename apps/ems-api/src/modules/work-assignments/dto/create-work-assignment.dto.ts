import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export class CreateWorkAssignmentDto {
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
  @IsBoolean()
  isPrimary?: boolean;

  @IsOptional()
  @IsString()
  assignmentRole?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsUuidLike()
  assignedBy?: string;
}
