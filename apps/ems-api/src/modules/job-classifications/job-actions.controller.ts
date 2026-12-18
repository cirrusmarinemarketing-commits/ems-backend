import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JobActionsService } from './job-actions.service';
import { CreateJobActionDto } from './dto/create-job-action.dto';
import { UpdateJobActionDto } from './dto/update-job-action.dto';
import { JobClassificationQueryDto } from './dto/job-classification-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

// Mirrors job-systems.controller.ts exactly -- same permission reasoning
// (see that file's own comment), applied to operations.job_actions.
@Controller('job-actions')
export class JobActionsController {
  constructor(private readonly service: JobActionsService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.read')
  @Get()
  findAll(@Query() query: JobClassificationQueryDto) {
    return this.service.findAll(query);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.read')
  @Get(UUID_PARAM)
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.create')
  @Post()
  create(@Body() dto: CreateJobActionDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdateJobActionDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Patch(`${UUID_PARAM}/activate`)
  activate(@Param('id') id: string) {
    return this.service.setActive(id, true);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Patch(`${UUID_PARAM}/deactivate`)
  deactivate(@Param('id') id: string) {
    return this.service.setActive(id, false);
  }
}
