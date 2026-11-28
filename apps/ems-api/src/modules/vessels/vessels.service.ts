import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Vessel } from './entities/vessel.entity';
import { CreateVesselDto } from './dto/create-vessel.dto';
import { UpdateVesselDto } from './dto/update-vessel.dto';
import { rethrowDbError } from '../../common/db-error.util';

// claude_prompt.txt ("Phase 1 of a new ship-repair project system"), Task 2:
// shaped on projects.service.ts -- same create/findAll/findOne/update/remove
// shape, same rethrowDbError usage.
@Injectable()
export class VesselsService {
  constructor(
    @InjectRepository(Vessel)
    private readonly vesselsRepository: Repository<Vessel>,
  ) {}

  findAll(): Promise<Vessel[]> {
    return this.vesselsRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Vessel | null> {
    return this.vesselsRepository.findOne({ where: { id } });
  }

  // claude_prompt.txt ("Backend phase 2 of the ship-repair project
  // system"), Part 2: createdBy is now a separate, server-resolved
  // parameter -- CreateVesselDto no longer has a createdBy field at all.
  async create(dto: CreateVesselDto, createdBy: string): Promise<Vessel> {
    try {
      const entity = this.vesselsRepository.create({ ...dto, createdBy });
      return await this.vesselsRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateVesselDto): Promise<Vessel | null> {
    try {
      await this.vesselsRepository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // projects.projects.vessel_id is ON DELETE RESTRICT -- deleting a vessel
  // still referenced by a project fails at the database level and surfaces
  // as a clean 409 via rethrowDbError, not a 500.
  async remove(id: string): Promise<void> {
    try {
      await this.vesselsRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
