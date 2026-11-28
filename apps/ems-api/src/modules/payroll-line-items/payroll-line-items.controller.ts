import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { PayrollLineItemService } from './payroll-line-items.service';
import { CreatePayrollLineItemDto } from './dto/create-payroll-line-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('payroll-line-items')
export class PayrollLineItemController {
  constructor(private readonly service: PayrollLineItemService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  findAll(@Query('payrollRecordId') payrollRecordId?: string) {
    return this.service.findAll(payrollRecordId);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`PayrollLineItem ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.create')
  @Post()
  create(@Body() dto: CreatePayrollLineItemDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
  }
}
