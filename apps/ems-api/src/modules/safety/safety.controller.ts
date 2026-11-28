import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { SafetyIncidentService } from './safety.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

@Controller('safety')
export class SafetyIncidentController {
  constructor(private readonly service: SafetyIncidentService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('safety.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('safety.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`SafetyIncident ${id} not found`);
    return record;
  }
}
