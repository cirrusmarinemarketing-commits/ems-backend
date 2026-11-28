import { Body, Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { DeviceScansService } from './device-scans.service';
import { AssignDeviceUserMapDto } from './dto/assign-device-user-map.dto';

@Controller('device-user-map')
export class DeviceUserMapController {
  constructor(private readonly service: DeviceScansService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('device_scans.read')
  @Get()
  async findAll() {
    return this.service.findAllDeviceUserMap();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('device_scans.update')
  @Put(':deviceUserCode')
  async assign(@Param('deviceUserCode') deviceUserCode: string, @Body() dto: AssignDeviceUserMapDto) {
    return this.service.assignDeviceUserMap(deviceUserCode, dto.teamMemberId);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('device_scans.update')
  @Delete(':deviceUserCode')
  async unassign(@Param('deviceUserCode') deviceUserCode: string) {
    await this.service.unassignDeviceUserMap(deviceUserCode);
    return { deviceUserCode, unassigned: true };
  }
}
