import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { LotLinesSearchQueryDto } from './dto/lot-lines-search-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Round 11: Stock adjustments"), Task 2: "create,
// list, get one, approve, reject (authentication only)." Every route
// here is new (see stock-adjustments.service.ts's own note on why this
// means JwtAuthGuard only, on all five, not a subset) -- no
// PermissionGuard, no @RequirePermission anywhere in this controller.
//
// lot-lines-search backs Task 3's create-form picker -- declared before
// :id so it isn't swallowed by the :id route.
@Controller('inventory/stock-adjustments')
export class StockAdjustmentsController {
  constructor(private readonly service: StockAdjustmentsService) {}

  @UseGuards(JwtAuthGuard)
  @Get('lot-lines-search')
  searchLotLines(@Query() query: LotLinesSearchQueryDto) {
    return this.service.searchLotLines(query);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() dto: CreateStockAdjustmentDto, @CurrentUser() user: User) {
    return this.service.createAdjustment(dto, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approveAdjustment(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.rejectAdjustment(id, user.id);
  }
}
