import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { StockReservationsService } from './stock-reservations.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: read-only now (see the entity/service's own note).
// stock_reservations.read already exists as a permission code (pre-dates
// this round) -- reused as-is, not a new code.
@Controller('stock-reservations')
export class StockReservationsController {
  constructor(private readonly stockReservationsService: StockReservationsService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('stock_reservations.read')
  @Get()
  findAll(@Query('partId') partId?: string, @Query('status') status?: string) {
    return this.stockReservationsService.findAll(partId, status);
  }
}
