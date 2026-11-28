import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Brand } from './entities/brand.entity';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// [Merge step 6] Lifted from inventory_sys's own BrandsService --
// items.brand_id REFERENCES inventory.brands(id) with no ON DELETE clause
// (implicit RESTRICT, confirmed live), so remove() genuinely can hit an
// FK-in-use violation -- rethrowDbError turns that into a clean 409, same
// treatment every other ported service in this repo already uses (not
// inventory_sys's own custom "cannot be deleted because..." message, which
// no other ported module replicates either).
@Injectable()
export class BrandService {
  constructor(
    @InjectRepository(Brand)
    private readonly repository: Repository<Brand>,
  ) {}

  findAll(search?: string): Promise<Brand[]> {
    return this.repository.find({
      where: search ? { name: ILike(`%${search}%`) } : {},
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Brand> {
    const brand = await this.repository.findOne({ where: { id } });
    if (!brand) {
      throw new NotFoundException(`Brand ${id} not found`);
    }
    return brand;
  }

  async create(dto: CreateBrandDto, createdBy: string): Promise<Brand> {
    const brand = this.repository.create({ ...dto, createdBy });
    try {
      return await this.repository.save(brand);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async update(id: string, dto: UpdateBrandDto): Promise<Brand> {
    const brand = await this.findOne(id);
    Object.assign(brand, dto);
    try {
      return await this.repository.save(brand);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async remove(id: string): Promise<{ message: string; id: string }> {
    const brand = await this.findOne(id);
    try {
      await this.repository.remove(brand);
    } catch (error) {
      rethrowDbError(error);
    }
    return { message: 'Brand deleted successfully', id };
  }
}
