import {
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  ArrayUnique,
  MaxLength,
} from 'class-validator';

export class TransferUserDepartmentDto {
  @IsUUID()
  userId: string;

  @IsUUID()
  newDepartmentId: string;

  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  newRoleIds: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string | null;
}