import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { LeaveBalanceAdjustmentService } from './ledger.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('leave/ledger')
export class LeaveBalanceAdjustmentController {
  constructor(private readonly service: LeaveBalanceAdjustmentService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('leave.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`LeaveBalanceAdjustment ${id} not found`);
    return record;
  }
}
