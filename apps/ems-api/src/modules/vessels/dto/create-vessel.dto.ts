import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 2: ownerName removed (now lives on Project, see create-project.dto.ts);
// createdBy removed from the body -- VesselsController now resolves it from
// the authenticated caller (@CurrentUser()), never trusted from the client.
//
// claude_prompt.txt ("Reject empty names on the NEW DTOs only"): @IsNotEmpty()
// added -- v5's test found POST {name:""} succeeded. Legacy CreateProjectDto/
// UpdateProjectDto are deliberately NOT touched by this same fix.
export class CreateVesselDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  // claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
  // Vessel Abbreviation DTO"), Issue 2: projects.vessels.vessel_abbreviation
  // already exists (added, schema-only, by 1796207000000-
  // WorkOrderJobClassification) but had no DTO field, so the global
  // ValidationPipe's forbidNonWhitelisted rejected any request sending
  // vesselAbbreviation with a 400. Optional, matching this entity's own
  // nullable column -- omitting it leaves the column NULL, same as every
  // other optional field in this codebase (e.g. CreateWorkOrderDto's
  // description). Not `@IsNotEmpty()` like `name` above -- an empty
  // abbreviation isn't a validation error, it's simply "none given."
  @IsOptional()
  @IsString()
  vesselAbbreviation?: string;
}
