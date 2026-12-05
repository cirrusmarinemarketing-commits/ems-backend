import { Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { DamagedItemsService } from './damaged-items.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 2.5: GET routes reuse the existing
// `requisitions.read` permission (same precedent ReturnsController/
// SalesController already set -- a return/sale/damaged-item is the
// same actor-tier read, not a reason to mint a new read-only permission
// code for one more small feature). The two mutating routes are gated
// behind the new `damaged_items.manage` permission instead (see
// 1796188000000-DamagedItemsPermission) -- "only appropriately
// authorized users may change damaged inventory to good or deactivate
// inventory."
@Controller('inventory/damaged-items')
export class DamagedItemsController {
  constructor(private readonly service: DamagedItemsService) {}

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

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('damaged_items.manage')
  @Patch(':id/mark-good')
  markGood(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.markGood(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('damaged_items.manage')
  @Patch(':id/deactivate')
  deactivate(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.deactivate(id, user.id);
  }
}
