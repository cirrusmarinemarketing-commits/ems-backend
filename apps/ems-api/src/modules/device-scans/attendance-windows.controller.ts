import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { DeviceScansService } from './device-scans.service';
import { UpdateAttendanceWindowDto } from './dto/update-attendance-window.dto';

@Controller('attendance-windows')
export class AttendanceWindowsController {
  constructor(private readonly service: DeviceScansService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('device_scans.read')
  @Get()
  async findAll() {
    return this.service.findAllWindows();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('device_scans.update')
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateAttendanceWindowDto) {
    return this.service.updateWindow(id, dto);
  }
}
