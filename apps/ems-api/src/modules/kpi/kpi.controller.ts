import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { KpiGoalService } from './kpi.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';
import { PermissionsService } from '../auth/permissions.service';

@Controller('kpi')
export class KpiGoalController {
  constructor(
    private readonly service: KpiGoalService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] Before this round, findAll()/findOne() had no ownership
  // check -- any kpi.read holder, including Staff (role description:
  // "Create/read access on OWN operational records"), could list or fetch
  // another named employee's individual performance goal (target/current
  // value, milestones). Same role boundary as team-members/expense-claims:
  // Manager/Viewer are documented org-wide readers and are left unrestricted.
  private async isSelfServiceScoped(userId: string): Promise<boolean> {
    const [isTechnician, isStaff, permissionCodes] = await Promise.all([
      this.permissionsService.isTechnician(userId),
      this.permissionsService.isStaff(userId),
      this.permissionsService.getPermissionCodesForUser(userId),
    ]);
    if (!isTechnician && !isStaff) return false;
    if (!permissionCodes.has('kpi.update')) return true;

    try {
      await this.permissionsService.assertPermission(userId, 'kpi.update');
      return false;
    } catch (error) {
      if (error instanceof ForbiddenException) return true;
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('kpi.read')
  @Get()
  async findAll(@CurrentUser() user: User) {
    if (await this.isSelfServiceScoped(user.id)) {
      return this.service.findAllForAssigneeOrUnassigned(user.id);
    }
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('kpi.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`KpiGoal ${id} not found`);
    if (record.assignedTo && record.assignedTo !== user.id && (await this.isSelfServiceScoped(user.id))) {
      throw new ForbiddenException('You can only view your own KPI goals');
    }
    return record;
  }
}
