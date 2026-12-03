import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { StockAdjustmentsService } from './stock-adjustments.service';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { LotLinesSearchQueryDto } from './dto/lot-lines-search-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("v229 -- Complete Stock Adjustment Authorization and
// Lifecycle Security Remediation"): all five routes used to be
// JwtAuthGuard only -- "Round 11"'s own comment explicitly said no
// permission codes existed yet for this feature, but this round's own
// investigation found core.permissions already had an unused
// `stock_adjustments.create` code sitting dormant, never wired here.
// Migration 1796182000000-StockAdjustmentsPermissionModule adds the two
// missing actions (`.read`, `.approve`) under the same existing module.
// `.approve` deliberately gates BOTH approve and reject -- no sibling
// Inventory workflow in this codebase splits those into separate codes,
// and inventing that split here (rather than reusing the one established
// pattern) would be exactly the "silently invent a new policy" this
// round's own task explicitly warns against. See
// stock-adjustments.service.ts's own comment for the self-approval
// protection this round also added -- a SEPARATE check from this
// permission gate, since holding `.approve` does not by itself prevent
// approving one's own adjustment.
//
// lot-lines-search backs Task 3's create-form picker -- declared before
// :id so it isn't swallowed by the :id route. Left ungated (JwtAuthGuard
// only): it is a pure lookup helper for populating the create form, not
// a Stock Adjustment record itself, and was explicitly out of this
// round's five-route scope.
@Controller('inventory/stock-adjustments')
export class StockAdjustmentsController {
  constructor(private readonly service: StockAdjustmentsService) {}

  @UseGuards(JwtAuthGuard)
  @Get('lot-lines-search')
  searchLotLines(@Query() query: LotLinesSearchQueryDto) {
    return this.service.searchLotLines(query);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('stock_adjustments.create')
  @Post()
  create(@Body() dto: CreateStockAdjustmentDto, @CurrentUser() user: User) {
    return this.service.createAdjustment(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('stock_adjustments.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('stock_adjustments.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('stock_adjustments.approve')
  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.approveAdjustment(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('stock_adjustments.approve')
  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.rejectAdjustment(id, user.id);
  }
}
