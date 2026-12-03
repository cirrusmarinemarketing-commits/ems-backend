import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { LeaveBalanceAdjustmentService } from './ledger.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { PermissionsService } from '../../auth/permissions.service';
import { User } from '../../user-access/entities/user.entity';

// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] Same gap and same fix as balances.controller.ts/
// leave.controller.ts -- see their own comments.
@Controller('leave/ledger')
export class LeaveBalanceAdjustmentController {
  constructor(
    private readonly service: LeaveBalanceAdjustmentService,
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
    if (!record) throw new NotFoundException(`LeaveBalanceAdjustment ${id} not found`);
    if (record.employeeId !== user.id && !(await this.canViewAllLeave(user.id))) {
      throw new ForbiddenException('You can only view your own leave ledger');
    }
    return record;
  }
}
