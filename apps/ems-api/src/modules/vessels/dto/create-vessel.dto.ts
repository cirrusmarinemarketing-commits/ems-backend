import { IsNotEmpty, IsString } from 'class-validator';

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
}
