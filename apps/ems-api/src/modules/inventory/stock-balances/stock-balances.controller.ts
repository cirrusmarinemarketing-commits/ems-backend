import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { StockBalancesService } from './stock-balances.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

// Merge step 4a -- moved from inventory_sys's own StockBalancesController.
// Pure read-only view, same inventory.read gate as every other read
// endpoint in this module.
//
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten over the Round 1 balance views -- :id is
// now a part id (balance per item/warehouse/lot no longer exists; there
// is no warehouse any more, and balance is now per part, with a per-lot
// breakdown returned alongside it).
@Controller('inventory/stock-balances')
export class StockBalancesController {
  constructor(private readonly service: StockBalancesService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }
}
