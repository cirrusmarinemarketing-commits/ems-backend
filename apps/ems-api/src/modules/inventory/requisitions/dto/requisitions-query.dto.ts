import { IsOptional } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class RequisitionsQueryDto {
  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;
}
