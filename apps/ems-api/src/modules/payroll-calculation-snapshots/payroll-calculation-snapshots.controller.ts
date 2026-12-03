import { Controller, ForbiddenException, Get, NotFoundException, Query, UseGuards } from '@nestjs/common';
import { PayrollCalculationSnapshotService } from './payroll-calculation-snapshots.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PermissionsService } from '../auth/permissions.service';
import { User } from '../user-access/entities/user.entity';

// Wrapped in an object, not a bare nullable body -- see
// WorkSessionController.findActive for why a plain `null` return breaks a
// frontend's `res.json()`.
//
// [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
// Finding 4] This route used to have no ownership check at all -- any
// `payroll.read` holder (confirmed live to include Technician) could
// supply/guess any payrollRecordId and retrieve that employee's
// calculation breakdown (socialSecurityBaseUsed, actualHours,
// overtimeHours, etc.), the exact same pattern as Finding 1/2. Fixed
// with the same compensation.read elevated tier.
@Controller('payroll-calculation-snapshots')
export class PayrollCalculationSnapshotController {
  constructor(
    private readonly service: PayrollCalculationSnapshotService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canViewAllPayroll(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('compensation.read');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  async findByPayrollRecord(@Query('payrollRecordId') payrollRecordId: string, @CurrentUser() user: User) {
    if (!payrollRecordId) throw new NotFoundException('payrollRecordId query param is required');
    if (!(await this.canViewAllPayroll(user.id))) {
      const ownerId = await this.service.getParentEmployeeId(payrollRecordId);
      if (ownerId !== user.id) {
        throw new ForbiddenException('You can only view your own payroll calculation snapshot');
      }
    }
    const snapshot = await this.service.findByPayrollRecord(payrollRecordId);
    return { snapshot };
  }
}
