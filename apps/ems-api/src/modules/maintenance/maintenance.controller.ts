import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { MaintenanceScheduleService } from './maintenance.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

@Controller('maintenance')
export class MaintenanceScheduleController {
  constructor(private readonly service: MaintenanceScheduleService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('maintenance.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('maintenance.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`MaintenanceSchedule ${id} not found`);
    return record;
  }
}
