import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { VehicleService } from './fleet.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

@Controller('fleet')
export class VehicleController {
  constructor(private readonly service: VehicleService) {}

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
    if (!record) throw new NotFoundException(`Vehicle ${id} not found`);
    return record;
  }
}
