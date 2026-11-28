import { IsInt, IsString } from 'class-validator';

export class CreateWorkTypeDto {
  @IsInt()
  code: number;

  @IsString()
  name: string;
}
