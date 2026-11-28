import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CostProfitService } from './cost-profit.service';

@Controller('sales/reports')
export class CostProfitController {
  constructor(private readonly service: CostProfitService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.reports.read')
  @Get('cost-profit')
  getCostProfit(@Query('month') month?: string, @Query('statuses') statuses?: string) {
    return this.service.getCostProfitReport(month, statuses);
  }

  // claude_prompt.txt ("Cost & Profit report ... monthly Dashboard"), 1.2.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.reports.read')
  @Get('cost-profit/monthly')
  getCostProfitMonthly(@Query('month') month?: string, @Query('months') months?: string) {
    return this.service.getMonthlyCostProfitReport(month, months);
  }
}
