import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { PayrollLineItemService } from './payroll-line-items.service';
import { CreatePayrollLineItemDto } from './dto/create-payroll-line-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../user-access/entities/user.entity';
import { PermissionsService } from '../auth/permissions.service';

const UUID_PARAM = ':id';

@Controller('payroll-line-items')
export class PayrollLineItemController {
  constructor(
    private readonly service: PayrollLineItemService,
    // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224
    // -- Finding 2] A PayrollLineItem has no employeeId of its own; a
    // line item's own payrollRecordId or id could otherwise be
    // manipulated to retrieve another employee's financial breakdown
    // even though payroll.read alone was never meant to grant that --
    // same confirmed gap as Finding 1, same fix (reuse compensation.read
    // as the elevated tier), applied one level down through the parent
    // record.
    private readonly permissionsService: PermissionsService,
  ) {}

  private async canViewAllPayroll(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has('compensation.read');
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get()
  async findAll(@CurrentUser() user: User, @Query('payrollRecordId') payrollRecordId?: string) {
    if (await this.canViewAllPayroll(user.id)) {
      return this.service.findAll(payrollRecordId);
    }
    if (payrollRecordId) {
      const ownerId = await this.service.getParentEmployeeId(payrollRecordId);
      if (ownerId !== user.id) {
        throw new ForbiddenException('You can only view line items for your own payroll records');
      }
      return this.service.findAll(payrollRecordId);
    }
    // No specific record requested: self-service default is every line
    // item across the caller's OWN payroll records, never everyone's.
    return this.service.findAllForEmployee(user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('payroll.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`PayrollLineItem ${id} not found`);
    if (!(await this.canViewAllPayroll(user.id))) {
      const ownerId = await this.service.getParentEmployeeId(record.payrollRecordId);
      if (ownerId !== user.id) {
        throw new ForbiddenException('You can only view your own payroll line items');
      }
    }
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
