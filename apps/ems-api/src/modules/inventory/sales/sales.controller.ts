import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { SalesService } from './sales.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { RejectSaleDto } from './dto/reject-sale.dto';
import { RecordSalePaymentDto, ReverseSalePaymentDto } from './dto/sale-payment.dto';
import { SalePaymentsService } from './sale-payments.service';
import { ParseUuidLikePipe } from '../../../common/parse-uuid-like.pipe';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: same shape as RequisitionsController/
// ReturnsController. Reuses requisitions.create/.read (same reasoning as
// ReturnsController: the same inventory-request actor-tier, no new
// permission code created). Untouched by Round 4 -- "Do not touch the
// permission checks that Round 3 already put on the other endpoints."
//
// claude_prompt.txt ("Round 4: Approval routes"): POST :id/approve and
// POST :id/reject are now wired, JwtAuthGuard only -- no permission
// check of any kind, same reasoning as RequisitionsController.
@Controller('inventory/sales')
export class SalesController {
  constructor(
    private readonly service: SalesService,
    private readonly paymentsService: SalePaymentsService,
  ) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.create')
  @Post()
  create(@Body() dto: CreateSaleDto, @CurrentUser() user: User) {
    return this.service.createSale(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approveSale(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: RejectSaleDto, @CurrentUser() user: User) {
    return this.service.rejectSale(id, user.id, dto?.remark);
  }

  // Edit a rejected sale and send it back for approval (same permission as creating a sale).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.create')
  @Post(':id/resubmit')
  resubmit(@Param('id') id: string, @Body() dto: CreateSaleDto) {
    return this.service.resubmitSale(id, dto);
  }

  // Record that the invoice of an approved sale was delivered to the customer (same permission as approving).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.approve')
  @Post(':id/deliver')
  deliver(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.deliverSale(id, user.id);
  }

  // Deposit / installment payments (inventory.sale_payments). Recording and reversing use the same permission as deliver.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.read')
  @Get(':id/payments')
  listPayments(@Param('id', ParseUuidLikePipe) id: string) {
    return this.paymentsService.list(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.approve')
  @Post(':id/payments')
  recordPayment(@Param('id', ParseUuidLikePipe) id: string, @Body() dto: RecordSalePaymentDto, @CurrentUser() user: User) {
    return this.paymentsService.record(id, dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('requisitions.approve')
  @Post(':id/payments/:paymentId/reverse')
  reversePayment(
    @Param('id', ParseUuidLikePipe) id: string,
    @Param('paymentId', ParseUuidLikePipe) paymentId: string,
    @Body() dto: ReverseSalePaymentDto,
    @CurrentUser() user: User,
  ) {
    return this.paymentsService.reverse(id, paymentId, dto.remark, user.id);
  }
}
