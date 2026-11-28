import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2: ownerName removed (now lives on Project).
//
// claude_prompt.txt ("Reject empty names on the NEW DTOs only"):
// @IsNotEmpty() added alongside the existing @IsOptional() -- omitting
// `name` entirely is still fine (IsOptional short-circuits), but sending
// `name: ""` is now rejected the same as on create.
export class UpdateVesselDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;
}
