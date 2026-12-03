import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ExpenseClaimService } from './expense-claims.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';
import { PermissionsService } from '../auth/permissions.service';

@Controller('expense-claims')
export class ExpenseClaimController {
  constructor(
    private readonly service: ExpenseClaimService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] Before this round, findAll()/findOne() took no parameters at
  // all -- any expense_claims.read holder got EVERY employee's expense
  // claims (amounts, receipt URLs, review notes) unconditionally, despite
  // Staff's own documented self-service-only design ("Create/read access on
  // own operational records"). Same role boundary and same rationale as
  // team-members.controller.ts's isSelfServiceScoped(): Manager/Viewer are
  // deliberately NOT restricted here, since their role descriptions are
  // explicit org-wide read ("read-only on... expense claims" /
  // "read-only access across operational modules").
  private async isSelfServiceScoped(userId: string): Promise<boolean> {
    const [isTechnician, isStaff, permissionCodes] = await Promise.all([
      this.permissionsService.isTechnician(userId),
      this.permissionsService.isStaff(userId),
      this.permissionsService.getPermissionCodesForUser(userId),
    ]);
    if (!isTechnician && !isStaff) return false;
    if (!permissionCodes.has('expense_claims.update')) return true;

    try {
      await this.permissionsService.assertPermission(userId, 'expense_claims.update');
      return false;
    } catch (error) {
      if (error instanceof ForbiddenException) return true;
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('expense_claims.read')
  @Get()
  async findAll(@CurrentUser() user: User) {
    if (await this.isSelfServiceScoped(user.id)) {
      return this.service.findAllForSubmitter(user.id);
    }
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('expense_claims.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ExpenseClaim ${id} not found`);
    if (record.submitterId !== user.id && (await this.isSelfServiceScoped(user.id))) {
      throw new ForbiddenException('You can only view your own expense claims');
    }
    return record;
  }
}
