import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ItemCategory } from './entities/item-category.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { ItemCategoryController } from './item-categories.controller';
import { ItemCategoryService } from './item-categories.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ItemCategory, InventoryItem, User]), AuthModule],
  controllers: [ItemCategoryController],
  providers: [ItemCategoryService],
  exports: [ItemCategoryService],
})
export class ItemCategoryModule {}
