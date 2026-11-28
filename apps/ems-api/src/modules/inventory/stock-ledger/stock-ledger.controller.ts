import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { StockLedgerService } from './stock-ledger.service';
import { StockLedgerQueryDto } from './dto/stock-ledger-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

// Merge step 4a -- moved from inventory_sys's own StockLedgerController
// (GET /stock-ledger, GET /stock-ledger/:id, both previously unguarded
// there, not even JwtAuthGuard). Pure read-only append-only movement
// history. Same inventory.read gate as every other read endpoint in this
// module, matching the precedent v115 already set for companies/brands --
// no new permission code needed.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: GET /inventory/stock-movements (the separate,
// narrower-filtered route over the same table) is gone -- its module was
// removed in Step 2 (stock-movements' own table no longer exists either).
@Controller('inventory/stock-ledger')
export class StockLedgerController {
  constructor(private readonly service: StockLedgerService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get()
  findAll(@Query() query: StockLedgerQueryDto) {
    return this.service.findAll(query);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
}
