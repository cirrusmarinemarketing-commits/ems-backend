import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ToolCheckoutService } from './checkouts.service';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../../auth/guards/permission.guard';
import { RequirePermission } from '../../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { User } from '../../../user-access/entities/user.entity';
import { PermissionsService } from '../../../auth/permissions.service';

@Controller('assets/tools/checkouts')
export class ToolCheckoutController {
  constructor(
    private readonly service: ToolCheckoutService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
  // Finding 3] Before this round, findAll()/findOne() had no ownership
  // check -- any assets.read holder, including Staff (role description:
  // "Create/read access on OWN operational records"), could see every
  // employee's tool-borrowing history. Same role boundary as v224's
  // team-members/expense-claims/kpi fixes: Viewer and Stock/Store are
  // deliberately left unrestricted (no documented self-service-only text
  // for either), only Staff/Technician self-scope.
  private async isSelfServiceScoped(userId: string): Promise<boolean> {
    const [isTechnician, isStaff, permissionCodes] = await Promise.all([
      this.permissionsService.isTechnician(userId),
      this.permissionsService.isStaff(userId),
      this.permissionsService.getPermissionCodesForUser(userId),
    ]);
    if (!isTechnician && !isStaff) return false;
    if (!permissionCodes.has('assets.update')) return true;

    try {
      await this.permissionsService.assertPermission(userId, 'assets.update');
      return false;
    } catch (error) {
      if (error instanceof ForbiddenException) return true;
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('assets.read')
  @Get()
  async findAll(@CurrentUser() user: User) {
    if (await this.isSelfServiceScoped(user.id)) {
      return this.service.findAllForBorrower(user.id);
    }
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('assets.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ToolCheckout ${id} not found`);
    if (record.borrowerId !== user.id && (await this.isSelfServiceScoped(user.id))) {
      throw new ForbiddenException('You can only view your own tool checkouts');
    }
    return record;
  }
}
