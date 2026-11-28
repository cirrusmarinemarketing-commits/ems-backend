import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { PayrollPeriodService } from './payroll-periods.service';
import { CreatePayrollPeriodDto } from './dto/create-payroll-period.dto';
import { UpdatePayrollPeriodDto } from './dto/update-payroll-period.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';

const UUID_PARAM = ':id';

@Controller('payroll-periods')
export class PayrollPeriodController {
  constructor(private readonly service: PayrollPeriodService) {}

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
    if (!record) throw new NotFoundException(`PayrollPeriod ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.create')
  @Post()
  create(@Body() dto: CreatePayrollPeriodDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdatePayrollPeriodDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
  }

  // [Actor-trust fix] calculatedBy/userId used to be client-supplied DTO
  // fields (CalculatePayrollPeriodDto/StatusActorDto, both now deleted) --
  // any caller holding payroll.approve could record an arbitrary actor id.
  // Resolved from the authenticated caller instead, same as job-parts/
  // technician-reports' equivalent fixes. These routes were already
  // correctly gated on payroll.approve -- this only changes WHOSE id gets
  // recorded, not whether the call is allowed.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.approve')
  @Post(`${UUID_PARAM}/calculate`)
  calculate(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.calculate(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.approve')
  @Post(`${UUID_PARAM}/review`)
  review(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.review(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.approve')
  @Post(`${UUID_PARAM}/approve`)
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approve(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.approve')
  @Post(`${UUID_PARAM}/pay`)
  markPaid(@Param('id') id: string) {
    return this.service.markPaid(id);
  }
}
