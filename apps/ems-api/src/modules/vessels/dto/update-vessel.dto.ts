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

  // claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
  // Vessel Abbreviation DTO"), Issue 2: see create-vessel.dto.ts's own
  // comment on this field -- same optional, non-empty-not-required
  // convention. Omitting it on a PATCH leaves the existing value
  // unchanged, same as every other optional field on this DTO.
  @IsOptional()
  @IsString()
  vesselAbbreviation?: string;
}
