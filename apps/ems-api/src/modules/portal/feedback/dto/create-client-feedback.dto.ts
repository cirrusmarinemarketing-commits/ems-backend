import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';

export class CreateClientFeedbackDto {
  @IsUuidLike()
  accessTokenId: string;

  @IsOptional()
  @IsUuidLike()
  clientId?: string;

  @IsString()
  message: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsOptional()
  @IsString()
  senderName?: string;

  @IsOptional()
  @IsString()
  senderEmail?: string;
}
