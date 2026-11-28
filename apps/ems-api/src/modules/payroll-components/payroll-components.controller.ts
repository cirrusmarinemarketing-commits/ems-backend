import { Body, Controller, Get, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { PayrollComponentService } from './payroll-components.service';
import { CreatePayrollComponentDto } from './dto/create-payroll-component.dto';
import { UpdatePayrollComponentDto } from './dto/update-payroll-component.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('payroll-components')
export class PayrollComponentController {
  constructor(private readonly service: PayrollComponentService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`PayrollComponent ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.create')
  @Post()
  create(@Body() dto: CreatePayrollComponentDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdatePayrollComponentDto) {
    return this.service.update(id, dto);
  }
}
