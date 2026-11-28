import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { InteractionType } from './create-interaction.dto';

// clientId is reassignable here (DATABASE_V3.md §29 explicitly requires
// "moving an interaction to another client" to correctly re-recompute BOTH
// the old and new client's rollup dates -- see crm.interactions_after_change).
export class UpdateInteractionDto {
  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  @IsOptional()
  @IsUuidLike()
  contactId?: string;

  @IsOptional()
  @IsEnum(InteractionType)
  type?: InteractionType;

  @IsOptional()
  @IsDateString()
  occurredOn?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  outcome?: string;

  @IsOptional()
  @IsString()
  nextAction?: string;

  @IsOptional()
  @IsDateString()
  nextActionDate?: string;
}
