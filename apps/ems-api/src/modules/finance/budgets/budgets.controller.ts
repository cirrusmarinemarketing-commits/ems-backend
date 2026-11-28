import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { BudgetService } from './budgets.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

@Controller('finance/budgets')
export class BudgetController {
  constructor(private readonly service: BudgetService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('finance.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('finance.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Budget ${id} not found`);
    return record;
  }
}
