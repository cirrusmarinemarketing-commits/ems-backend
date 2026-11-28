import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { BrandService } from './brands.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';

const UUID_PARAM = ':id';

// [Merge step 6] Extended from the read-only v115 port (GET only) to the
// full CRUD surface lifted from inventory_sys's own BrandsController --
// same catalog/master-data tier as companies.controller.ts.
@Controller('inventory/brands')
export class BrandController {
  constructor(private readonly service: BrandService) {}

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.read')
  @Get()
  findAll(@Query('search') search?: string) {
    return this.service.findAll(search);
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
  create(@Body() dto: CreateBrandDto, @CurrentUser() user: User) {
    return this.service.create(dto, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdateBrandDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Delete(UUID_PARAM)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
