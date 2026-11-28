import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { InventoryItemService } from './items.service';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import { ItemsQueryDto } from './dto/items-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

// [Phase 1 — Authorization Hardening] Catalog/master-data management, not a
// job-part action -- deliberately gated on inventory.update (Owner/Admin/
// Manager only) for every mutation, even though Staff already holds
// inventory.create elsewhere in this task's scope (job-parts actions).
// Creating/editing a catalog item (cost, pricing, master record) is a
// Store/Admin function, distinct from a technician issuing/using/returning
// material against a job -- confirmed as the intended split, not left to
// inference.
@Controller('inventory/items')
export class InventoryItemController {
  constructor(private readonly service: InventoryItemService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get()
  findAll(@Query() query: ItemsQueryDto) {
    return this.service.findAll(query);
  }

  // claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
  // design"), Step 3: GET /inventory/items/stock-overview removed --
  // InventoryItemService.getStockOverview() was removed too (built on
  // tables Round 1 dropped; no renamed equivalent -- see items.service.ts).

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`InventoryItem ${id} not found`);
    return record;
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Post()
  create(@Body() dto: CreateInventoryItemDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateInventoryItemDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`InventoryItem ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`InventoryItem ${id} not found`);
    await this.service.remove(id);
  }
}
