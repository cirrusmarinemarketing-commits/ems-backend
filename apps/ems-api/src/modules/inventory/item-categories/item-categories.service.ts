import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ItemCategory } from './entities/item-category.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { CreateItemCategoryDto } from './dto/create-item-category.dto';
import { UpdateItemCategoryDto } from './dto/update-item-category.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// [Merge step 6] Lifted from inventory_sys's own ItemCategoriesService.
// items.category_id is ON DELETE SET NULL (confirmed live) -- a plain
// delete would succeed and silently orphan items from their category, so
// remove() keeps the same app-level in-use guard inventory_sys's own
// service has, not just relying on the DB.
@Injectable()
export class ItemCategoryService {
  constructor(
    @InjectRepository(ItemCategory)
    private readonly repository: Repository<ItemCategory>,
    @InjectRepository(InventoryItem)
    private readonly itemsRepository: Repository<InventoryItem>,
  ) {}

  findAll(): Promise<ItemCategory[]> {
    return this.repository.find({
      relations: { parent: true, children: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<ItemCategory> {
    const category = await this.repository.findOne({
      where: { id },
      relations: { parent: true, children: true },
    });
    if (!category) {
      throw new NotFoundException(`Item category ${id} not found`);
    }
    return category;
  }

  async create(dto: CreateItemCategoryDto): Promise<ItemCategory> {
    const category = this.repository.create(dto);
    try {
      return await this.repository.save(category);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async update(id: string, dto: UpdateItemCategoryDto): Promise<ItemCategory> {
    const category = await this.findOne(id);
    Object.assign(category, dto);
    try {
      return await this.repository.save(category);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async remove(id: string): Promise<{ message: string; id: string }> {
    const category = await this.findOne(id);

    const itemsUsingCategory = await this.itemsRepository.count({ where: { categoryId: id } });
    if (itemsUsingCategory > 0) {
      throw new BadRequestException(`${itemsUsingCategory} item(s) use this category — reassign them first.`);
    }

    try {
      await this.repository.remove(category);
    } catch (error) {
      rethrowDbError(error);
    }
    return { message: 'Item category deleted successfully', id };
  }
}
