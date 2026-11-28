import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { SystemModuleService } from './modules.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('settings/modules')
export class SystemModuleController {
  constructor(private readonly service: SystemModuleService) {}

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
    if (!record) throw new NotFoundException(`SystemModule ${id} not found`);
    return record;
  }
}
