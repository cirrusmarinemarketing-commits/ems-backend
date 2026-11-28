import { Body, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { PayrollPolicyService } from './payroll-policy.service';
import { CreatePayrollPolicySettingDto } from './dto/create-payroll-policy-setting.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

@Controller('payroll-policy')
export class PayrollPolicyController {
  constructor(private readonly service: PayrollPolicyService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  // GET /payroll-policy/current?asOfDate=YYYY-MM-DD -- registered before the
  // UUID :id route. Wrapped in an object, not a bare nullable body -- see
  // WorkSessionController.findActive for why a plain `null` return breaks a
  // frontend's `res.json()`.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get('current')
  async findCurrent(@Query('asOfDate') asOfDate?: string) {
    const current = await this.service.findAsOf(asOfDate);
    return { current };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`PayrollPolicySetting ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.create')
  @Post()
  create(@Body() dto: CreatePayrollPolicySettingDto) {
    return this.service.create(dto);
  }
}
