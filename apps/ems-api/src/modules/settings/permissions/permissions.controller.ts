import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { PermissionService } from './permissions.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('settings/permissions')
export class PermissionController {
  constructor(private readonly service: PermissionService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('settings.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Permission ${id} not found`);
    return record;
  }
}
