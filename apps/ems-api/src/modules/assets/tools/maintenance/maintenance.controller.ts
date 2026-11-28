import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ToolMaintenanceService } from './maintenance.service';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../../auth/guards/permission.guard';
import { RequirePermission } from '../../../auth/decorators/require-permission.decorator';

@Controller('assets/tools/maintenance')
export class ToolMaintenanceController {
  constructor(private readonly service: ToolMaintenanceService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('assets.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('assets.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ToolMaintenance ${id} not found`);
    return record;
  }
}
