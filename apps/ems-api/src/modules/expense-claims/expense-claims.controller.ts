import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ExpenseClaimService } from './expense-claims.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

@Controller('expense-claims')
export class ExpenseClaimController {
  constructor(private readonly service: ExpenseClaimService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('expense_claims.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('expense_claims.read')
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ExpenseClaim ${id} not found`);
    return record;
  }
}
