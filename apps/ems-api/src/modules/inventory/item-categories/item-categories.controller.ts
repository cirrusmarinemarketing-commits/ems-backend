import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ItemCategoryService } from './item-categories.service';
import { CreateItemCategoryDto } from './dto/create-item-category.dto';
import { UpdateItemCategoryDto } from './dto/update-item-category.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';

const UUID_PARAM = ':id';

// [Merge step 6] Extended from the read-only v62 port (GET only) to the
// full CRUD surface lifted from inventory_sys's own ItemCategoriesController.
@Controller('inventory/item-categories')
export class ItemCategoryController {
  constructor(private readonly service: ItemCategoryService) {}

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
  create(@Body() dto: CreateItemCategoryDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Patch(UUID_PARAM)
  update(@Param('id') id: string, @Body() dto: UpdateItemCategoryDto) {
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('inventory.update')
  @Delete(UUID_PARAM)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
