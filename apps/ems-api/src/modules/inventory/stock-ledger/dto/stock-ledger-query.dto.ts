import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../../common/is-uuid-like';
import { LedgerMovementType } from '../entities/stock-ledger.entity';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: partId replaces itemId/warehouseId (single-location
// design, no warehouse filter); movementType now only the 4 real Round 1
// values. Same pagination shape as before.
export class StockLedgerQueryDto {
  @IsOptional()
  @IsUuidLike()
  partId?: string;

  @IsOptional()
  @IsEnum(LedgerMovementType)
  movementType?: LedgerMovementType;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}
