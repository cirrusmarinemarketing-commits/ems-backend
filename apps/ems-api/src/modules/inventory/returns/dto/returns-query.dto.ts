import { IsOptional } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class ReturnsQueryDto {
  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;
}
