import { IsUUID } from 'class-validator';

// PUT /device-user-map/:deviceUserCode body -- the device user code itself
// is a URL param, not part of this DTO.
export class AssignDeviceUserMapDto {
  @IsUUID()
  teamMemberId: string;
}
