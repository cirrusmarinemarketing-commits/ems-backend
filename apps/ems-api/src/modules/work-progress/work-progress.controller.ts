import { Body, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { WorkProgressService } from './work-progress.service';
import { CreateWorkProgressUpdateDto } from './dto/create-work-progress-update.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('work-progress-updates')
export class WorkProgressController {
  constructor(private readonly service: WorkProgressService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.read')
  @Get()
  findAll(
    @Query('teamMemberId') teamMemberId?: string,
    @Query('projectId') projectId?: string,
    @Query('workOrderId') workOrderId?: string,
    @Query('scheduledJobId') scheduledJobId?: string,
    @Query('taskId') taskId?: string,
  ) {
    return this.service.findAll({ teamMemberId, projectId, workOrderId, scheduledJobId, taskId });
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`WorkProgressUpdate ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.create')
  @Post()
  create(@Body() dto: CreateWorkProgressUpdateDto) {
    return this.service.create(dto);
  }
}
