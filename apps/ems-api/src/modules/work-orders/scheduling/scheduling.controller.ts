import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ScheduledJobService } from './scheduling.service';
import { CreateScheduledJobDto } from './dto/create-scheduled-job.dto';
import { UpdateScheduledJobDto } from './dto/update-scheduled-job.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PermissionsService } from '../../auth/permissions.service';
import { WorkAssignmentService } from '../../work-assignments/work-assignments.service';
import { User } from '../../user-access/entities/user.entity';

const UUID_PARAM = ':id';

@Controller('work-orders/scheduling')
export class ScheduledJobController {
  constructor(
    private readonly service: ScheduledJobService,
    private readonly workAssignmentService: WorkAssignmentService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canSeeAllSchedules(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('work_orders.update');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.read')
  @Get()
  async findAll(@CurrentUser() user: User) {
    if (await this.canSeeAllSchedules(user.id)) return this.service.findAll();
    const assignments = await this.workAssignmentService.findAll({ teamMemberId: user.id });
    const scheduledJobIds = [...new Set(assignments.flatMap((assignment) => assignment.scheduledJobId ? [assignment.scheduledJobId] : []))];
    return this.service.findByIds(scheduledJobIds);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    if (!(await this.canSeeAllSchedules(user.id))) {
      const assignments = await this.workAssignmentService.findAll({
        teamMemberId: user.id,
        scheduledJobId: id,
      });
      if (assignments.length === 0) {
        throw new ForbiddenException('You can only view Scheduled Jobs assigned to you');
      }
    }
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ScheduledJob ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.create')
  @Post()
  create(@Body() dto: CreateScheduledJobDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateScheduledJobDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`ScheduledJob ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_orders.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`ScheduledJob ${id} not found`);
    await this.service.remove(id);
  }
}
