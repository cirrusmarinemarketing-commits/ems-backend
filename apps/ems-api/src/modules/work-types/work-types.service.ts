import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkType } from './entities/work-type.entity';
import { CreateWorkTypeDto } from './dto/create-work-type.dto';
import { UpdateWorkTypeDto } from './dto/update-work-type.dto';
import { rethrowDbError } from '../../common/db-error.util';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project
// system"), Part 2, item 3. Shaped on inventory/units' UnitService --
// same lookup-table CRUD shape. operations.work_orders.work_type_id is
// ON DELETE RESTRICT, so remove() genuinely can hit an FK-in-use
// violation -- rethrowDbError turns that into a clean 409, same as
// create/update's own duplicate code/name collision (code and name are
// both UNIQUE).
@Injectable()
export class WorkTypesService {
  constructor(
    @InjectRepository(WorkType)
    private readonly repository: Repository<WorkType>,
  ) {}

  findAll(): Promise<WorkType[]> {
    return this.repository.find({ order: { code: 'ASC' } });
  }

  async findOne(id: string): Promise<WorkType> {
    const workType = await this.repository.findOne({ where: { id } });
    if (!workType) throw new NotFoundException(`Work type ${id} not found`);
    return workType;
  }

  async create(dto: CreateWorkTypeDto): Promise<WorkType> {
    const workType = this.repository.create(dto);
    try {
      return await this.repository.save(workType);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async update(id: string, dto: UpdateWorkTypeDto): Promise<WorkType> {
    const workType = await this.findOne(id);
    Object.assign(workType, dto);
    try {
      return await this.repository.save(workType);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    try {
      await this.repository.delete({ id });
    } catch (error) {
      rethrowDbError(error);
    }
  }
}
