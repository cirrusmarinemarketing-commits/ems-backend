import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { LeaveBalanceService } from './balances.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PermissionsService } from '../../auth/permissions.service';
import { User } from '../../user-access/entities/user.entity';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] findAll() used to take no parameters at all and return
// EVERY employee's leave balance to any `leave.read` holder -- the same
// broadly-held, self-service-intended permission as leave.controller.ts
// (see its own comment). Fixed with the same `leave.approve` elevated
// tier and the same self-scoping pattern.
@Controller('leave/balances')
export class LeaveBalanceController {
  constructor(
    private readonly service: LeaveBalanceService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canViewAllLeave(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('leave.approve');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get()
  async findAll(@CurrentUser() user: User) {
    if (await this.canViewAllLeave(user.id)) return this.service.findAll();
    return this.service.findAllForEmployee(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`LeaveBalance ${id} not found`);
    if (record.employeeId !== user.id && !(await this.canViewAllLeave(user.id))) {
      throw new ForbiddenException('You can only view your own leave balance');
    }
    return record;
  }
}
