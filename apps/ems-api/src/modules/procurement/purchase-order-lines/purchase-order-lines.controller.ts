import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { PurchaseOrderLineService } from './purchase-order-lines.service';
import { CreatePurchaseOrderLineDto } from './dto/create-purchase-order-line.dto';
import { UpdatePurchaseOrderLineDto } from './dto/update-purchase-order-line.dto';
import { ReceivePurchaseOrderLineDto } from './dto/receive-purchase-order-line.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

// receive is retired: quantity_received is now raised only by completing a
// purchase receipt (inventory.purchase_receipts) that names this line via
// po_line_id -- the DB itself rejects a direct UPDATE from here. The route
// is kept (not removed) so an existing caller gets a clear, explicit
// rejection pointing at the real flow instead of a 404 -- see
// PurchaseOrderLineService.receive()'s own comment.
@Controller('procurement/purchase-order-lines')
export class PurchaseOrderLineController {
  constructor(private readonly service: PurchaseOrderLineService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`PurchaseOrderLine ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.create')
  @Post()
  create(@Body() dto: CreatePurchaseOrderLineDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdatePurchaseOrderLineDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.update')
  @Post(`${UUID_PARAM}/receive`)
  receive(@Param('id') id: string, @Body() dto: ReceivePurchaseOrderLineDto) {
    return this.service.receive(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('procurement.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
