import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { TimeEntryService } from './time-tracking.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

@Controller('time-tracking')
export class TimeEntryController {
  constructor(private readonly service: TimeEntryService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('time_tracking.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('time_tracking.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`TimeEntry ${id} not found`);
    return record;
  }
}
