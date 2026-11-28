import { Controller, Get, NotFoundException, Query, UseGuards } from '@nestjs/common';
import { PayrollCalculationSnapshotService } from './payroll-calculation-snapshots.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

// Wrapped in an object, not a bare nullable body -- see
// WorkSessionController.findActive for why a plain `null` return breaks a
// frontend's `res.json()`.
@Controller('payroll-calculation-snapshots')
export class PayrollCalculationSnapshotController {
  constructor(private readonly service: PayrollCalculationSnapshotService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  async findByPayrollRecord(@Query('payrollRecordId') payrollRecordId: string) {
    if (!payrollRecordId) throw new NotFoundException('payrollRecordId query param is required');
    const snapshot = await this.service.findByPayrollRecord(payrollRecordId);
    return { snapshot };
  }
}
