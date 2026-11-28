import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { VehicleLogService } from './logs.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('fleet/logs')
export class VehicleLogController {
  constructor(private readonly service: VehicleLogService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('fleet.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('fleet.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`VehicleLog ${id} not found`);
    return record;
  }
}
