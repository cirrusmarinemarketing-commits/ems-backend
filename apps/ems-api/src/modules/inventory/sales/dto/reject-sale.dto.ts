import { IsOptional, IsString } from 'class-validator';

// The remark is optional so the existing reject button, which sends no body, keeps working; a blank remark is ignored.
export class RejectSaleDto {
  @IsOptional()
  @IsString()
  remark?: string;
}
