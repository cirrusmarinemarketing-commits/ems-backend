import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ItemLotsService } from './item-lots.service';
import { CreateLotDto } from './dto/create-lot.dto';
import { UpdateLotDto } from './dto/update-lot.dto';
import { LotsQueryDto } from './dto/lots-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten for the Round 1 design -- create (receive)
// and read only, no update/delete (see item-lots.service.ts's own note on
// why). Gated inventory.update, same tier the previous item-lots module's
// create() already used -- receiving needs no approval, so this is
// deliberately not the gated approve tier.
//
// claude_prompt.txt ("Round 10: Lots and suppliers"): findAll/findOne/
// create keep the exact same inventory.read/inventory.update guards
// Round 2 already put on them -- not touched. The new update() route
// below is "protected only by the existing authentication; no permission
// checks" -- JwtAuthGuard alone, same reasoning as every other round
// that introduced a genuinely new route with no prior permission
// decision to preserve.
@Controller('inventory/item-lots')
export class ItemLotsController {
  constructor(private readonly itemLotsService: ItemLotsService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get()
  findAll(@Query() query: LotsQueryDto) {
    return this.itemLotsService.findAll(query);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.itemLotsService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Post()
  create(@Body() dto: CreateLotDto, @CurrentUser() user: User) {
    return this.itemLotsService.create(dto, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateLotDto, @CurrentUser() user: User) {
    return this.itemLotsService.update(id, dto, user.id);
  }
}
