import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { DeviceScansService } from './device-scans.service';
import { QueryDeviceScansDto } from './dto/query-device-scans.dto';

// claude_prompt.txt §5: "Only callers with the elevated permission may use
// these" -- see this module's Report for why `device_scans.read` (rather
// than reusing attendance.update) was chosen: this is a genuinely new,
// distinct resource, and there is no self-service tier for it at all
// (unlike AttendanceRecordController's own "everyone holds .read, only
// Admin/Manager/Owner also hold .update" split) -- granting
// `device_scans.read` only to Admin/Manager/Owner in the migration is what
// makes the single permission check below already "elevated-only".
@Controller('device-scans')
export class DeviceScansController {
  constructor(private readonly service: DeviceScansService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('device_scans.read')
  @Get()
  async findAll(@Query() query: QueryDeviceScansDto) {
    return this.service.findScans(query);
  }
}
