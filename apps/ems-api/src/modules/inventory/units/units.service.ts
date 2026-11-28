import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Unit } from './entities/unit.entity';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// [Merge step 6] Lifted from inventory_sys's own UnitsService --
// items.unit_id REFERENCES inventory.units(id) ON DELETE RESTRICT
// (confirmed live), so remove() genuinely can hit an FK-in-use violation --
// rethrowDbError turns that into a clean 409, same as create/update's own
// unique-name collision (idx_inventory_units_name).
@Injectable()
export class UnitService {
  constructor(
    @InjectRepository(Unit)
    private readonly repository: Repository<Unit>,
  ) {}

  findAll(): Promise<Unit[]> {
    return this.repository.find({ order: { name: 'ASC' } });
  }

  async findOne(id: string): Promise<Unit> {
    const unit = await this.repository.findOne({ where: { id } });
    if (!unit) {
      throw new NotFoundException(`Unit ${id} not found`);
    }
    return unit;
  }

  async create(dto: CreateUnitDto): Promise<Unit> {
    const unit = this.repository.create(dto);
    try {
      return await this.repository.save(unit);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async update(id: string, dto: UpdateUnitDto): Promise<Unit> {
    const unit = await this.findOne(id);
    Object.assign(unit, dto);
    try {
      return await this.repository.save(unit);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async remove(id: string): Promise<{ message: string; id: string }> {
    const unit = await this.findOne(id);
    try {
      await this.repository.remove(unit);
    } catch (error) {
      rethrowDbError(error);
    }
    return { message: 'Unit deleted successfully', id };
  }
}
