import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ActivityLogEntryService } from './activity-feed.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('overview/activity-feed')
export class ActivityLogEntryController {
  constructor(private readonly service: ActivityLogEntryService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('overview.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ActivityLogEntry ${id} not found`);
    return record;
  }
}
