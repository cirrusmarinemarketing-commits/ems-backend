import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { UnitService } from './units.service';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

// [Merge step 6] Extended from the read-only v115/v62 port (GET only) to
// the full CRUD surface lifted from inventory_sys's own UnitsController --
// same catalog/master-data tier as brands/companies.
@Controller('inventory/units')
export class UnitController {
  constructor(private readonly service: UnitService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get()
  findAll() {
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get(UUID_PARAM)
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Post()
  create(@Body() dto: CreateUnitDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdateUnitDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Delete(UUID_PARAM)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
