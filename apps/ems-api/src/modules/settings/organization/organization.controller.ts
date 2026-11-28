import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { OrganizationService } from './organization.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('settings/organization')
export class OrganizationController {
  constructor(private readonly service: OrganizationService) {}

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
    if (!record) throw new NotFoundException(`Organization ${id} not found`);
    return record;
  }
}
