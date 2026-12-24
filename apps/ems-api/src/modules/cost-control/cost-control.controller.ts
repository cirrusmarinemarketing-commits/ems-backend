import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CostControlService } from './cost-control.service';

@Controller('cost-control')
export class CostControlController {
  constructor(private readonly service: CostControlService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('cost_control.read')
  @Get('work-orders/:workOrderId')
  get(@Param('workOrderId', new ParseUUIDPipe()) workOrderId: string) {
    return this.service.get(workOrderId);
  }
}
