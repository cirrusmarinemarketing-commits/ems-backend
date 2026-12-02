import { IsBoolean, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { IsUuidLike } from '../../../common/is-uuid-like';

export class CheckInDto {
  // [Work Sessions Identity Refactoring, claude_prompt.txt] "Do not
  // require the client to submit the identity of the person checking
  // in." Self-service check-in (the normal case) derives the identity
  // from the authenticated JWT user in the controller -- this field is
  // optional and used only by a caller holding the work_orders.update
  // override to check a DIFFERENT person in on their behalf, the same
  // override this endpoint already supported under the old
  // `teamMemberId` name. Resolves to core.users.id directly; no
  // TeamMember lookup.
  @IsOptional()
  @IsUuidLike()
  userId?: string;

  @IsOptional()
  @IsUuidLike()
  projectId?: string;

  @IsOptional()
  @IsUuidLike()
  workOrderId?: string;

  @IsOptional()
  @IsUuidLike()
  scheduledJobId?: string;

  @IsOptional()
  @IsUuidLike()
  taskId?: string;

  // [§35] Job Check-in evidence -- mirrors CreateClockEventDto's shape
  // (attendance/clock/dto/create-clock-event.dto.ts). Every field is
  // optional: a session created with no browser geolocation permission, or
  // no photo-capture UI, is still a valid check-in.
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  accuracy?: number;

  @IsOptional()
  @IsString()
  selfieStorageKey?: string;

  // [§35] "Record when the technician starts the job. Allow recording
  // immediately or later." -- true records job start at the same instant as
  // check-in; omitted/false leaves startedAt null until a later
  // POST /work-sessions/:id/start call.
  @IsOptional()
  @IsBoolean()
  startNow?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}
