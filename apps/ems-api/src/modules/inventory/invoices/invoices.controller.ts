import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { RejectInvoiceDto } from './dto/reject-invoice.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Align stock_invoices with the stock-system form,
// add invoice routes and permissions in ems-backend, hide invoice sales
// from the Approval Center"), section 2: base path inventory/invoices,
// same JwtAuthGuard + PermissionGuard + @RequirePermission + @CurrentUser
// shape as RequisitionsController (which, unlike SalesController, already
// permission-guards its own approve/reject routes -- the task here asks
// for a permission code on every one of these 9 actions, so that is the
// controller this one follows). No delete route of any kind.
@Controller('inventory/invoices')
export class InvoicesController {
  constructor(private readonly service: InvoicesService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.create')
  @Post()
  createDraft(@Body() dto: CreateInvoiceDto, @CurrentUser() user: User) {
    return this.service.createDraft(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.update')
  @Patch(':id')
  updateDraft(@Param('id') id: string, @Body() dto: UpdateInvoiceDto, @CurrentUser() user: User) {
    return this.service.updateDraft(id, dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.submit')
  @Post(':id/submit')
  submit(@Param('id') id: string) {
    return this.service.submit(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.approve')
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approve(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.reject')
  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: RejectInvoiceDto, @CurrentUser() user: User) {
    return this.service.reject(id, dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.cancel')
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.cancel(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('invoices.deliver')
  @Post(':id/deliver')
  deliver(@Param('id') id: string) {
    return this.service.deliver(id);
  }
}
