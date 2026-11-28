import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { WorkAssignmentService } from './work-assignments.service';
import { CreateWorkAssignmentDto } from './dto/create-work-assignment.dto';
import { UpdateWorkAssignmentDto } from './dto/update-work-assignment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { TeamMemberService } from '../team-members/team-members.service';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// [Phase 1 — Authorization Hardening] hr.work_assignments is the table every
// other controller's own visibility scoping reads from (work-orders,
// job-parts, work-sessions) -- it must not be world-writable, and a plain
// technician querying the full/unfiltered roster (or someone else's
// assignments) must not be able to. `work_assignments.read` (new module,
// migration 1788499000000) is held only by Owner/Admin/Manager, mirroring
// exactly how those three roles hold full CRUD on work_orders/inventory
// today. An ordinary technician still needs GET access to their OWN
// assignments though -- MyWorkPage, the dashboard's Current State card, and
// the Job Check-in Work picker (AssignedWorkPicker) all call
// GET /work-assignments?teamMemberId=<self> directly and must keep working;
// that specific case is handled below as a self-service exception, not via
// the permission grant.
@Controller('work-assignments')
export class WorkAssignmentController {
  constructor(
    private readonly service: WorkAssignmentService,
    private readonly teamMemberService: TeamMemberService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canManageAssignments(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('work_assignments.read');
  }

  // No @RequirePermission here -- this route is reachable by ANY
  // authenticated user, but the handler itself enforces "the elevated
  // permission, or exactly your own teamMemberId, never both missing."
  // An unfiltered query, or a query for someone else's teamMemberId,
  // requires work_assignments.read.
  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(
    @CurrentUser() user: User,
    @Query('teamMemberId') teamMemberId?: string,
    @Query('projectId') projectId?: string,
    @Query('workOrderId') workOrderId?: string,
    @Query('scheduledJobId') scheduledJobId?: string,
    @Query('taskId') taskId?: string,
    // [My Work filtering fix] ?excludeCompletedWorkOrders=true -- opt-in,
    // see FindWorkAssignmentsQuery for why this doesn't change the default
    // response shape for any existing caller.
    @Query('excludeCompletedWorkOrders') excludeCompletedWorkOrders?: string,
  ) {
    if (!(await this.canManageAssignments(user.id))) {
      const me = await this.teamMemberService.findByUserId(user.id);
      if (!me || !teamMemberId || teamMemberId !== me.id) {
        throw new ForbiddenException('You can only view your own Work Assignments');
      }
    }
    return this.service.findAll({
      teamMemberId,
      projectId,
      workOrderId,
      scheduledJobId,
      taskId,
      excludeCompletedWorkOrders: excludeCompletedWorkOrders === 'true',
    });
  }

  @UseGuards(JwtAuthGuard)
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`WorkAssignment ${id} not found`);
    if (!(await this.canManageAssignments(user.id))) {
      const me = await this.teamMemberService.findByUserId(user.id);
      if (!me || record.teamMemberId !== me.id) {
        throw new ForbiddenException('You can only view your own Work Assignments');
      }
    }
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_assignments.create')
  @Post()
  create(@Body() dto: CreateWorkAssignmentDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_assignments.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateWorkAssignmentDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`WorkAssignment ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('work_assignments.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`WorkAssignment ${id} not found`);
    await this.service.remove(id);
  }
}
