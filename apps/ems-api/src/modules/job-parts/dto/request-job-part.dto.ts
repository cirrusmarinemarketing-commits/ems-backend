import { IsNumber, IsOptional, Min } from 'class-validator';

// planned -> requested. quantityRequested is optional: the ask usually
// carries over unchanged from quantityPlanned, but the estimate may have
// been revised before formally submitting it to Store
// (INVENTORY_PARTS_PROPOSAL.md §2).
export class RequestJobPartDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  quantityRequested?: number;
}
