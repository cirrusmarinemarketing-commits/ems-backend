import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JobSystemsService } from './job-systems.service';
import { CreateJobSystemDto } from './dto/create-job-system.dto';
import { UpdateJobSystemDto } from './dto/update-job-system.dto';
import { JobClassificationQueryDto } from './dto/job-classification-query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

// claude_prompt.txt ("Phase 2 -- Backend Job Classification CRUD & Work
// Order Integration"), Section 2: "Use the existing project permission
// conventions for Master Data management." Confirmed, not assumed: this
// codebase's own real convention for Master Data nested under a larger
// module is to reuse that module's EXISTING permission codes rather than
// mint a new module-specific set -- e.g. procurement/suppliers (Master
// Data for Suppliers) is gated by plain `procurement.read/.create/.update`,
// not a separate `suppliers.*` set (confirmed by reading
// suppliers.controller.ts). Job Systems/Job Actions are Work Order
// classification Master Data, so they reuse `work_orders.*` the same way
// -- `work_orders.read` for list/get, `work_orders.create` for create,
// `work_orders.update` for update and activate/deactivate. This is a
// deliberate departure from work-types.controller.ts's own JwtAuthGuard
// -only design (documented at the time as that round's own one-off
// choice, not a convention) -- this task's own instruction is more
// specific and points at the Suppliers-style pattern instead.
@Controller('job-systems')
export class JobSystemsController {
  constructor(private readonly service: JobSystemsService) {}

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
  create(@Body() dto: CreateJobSystemDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdateJobSystemDto) {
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
