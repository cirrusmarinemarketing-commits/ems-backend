import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export enum InteractionType {
  CALL = 'call',
  EMAIL = 'email',
  MEETING = 'meeting',
  NOTE = 'note',
  FOLLOW_UP = 'follow_up',
  DEMO = 'demo',
  OTHER = 'other',
}

export class CreateInteractionDto {
  @IsUuidLike()
  clientId: string;

  @IsOptional()
  @IsUuidLike()
  contactId?: string;

  @IsEnum(InteractionType)
  type: InteractionType;

  @IsDateString()
  occurredOn: string;

  @IsString()
  summary: string;

  @IsOptional()
  @IsString()
  outcome?: string;

  @IsOptional()
  @IsString()
  nextAction?: string;

  @IsOptional()
  @IsDateString()
  nextActionDate?: string;

  @IsUuidLike()
  createdBy: string;
}
