import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ToolMaintenance } from './entities/tool-maintenance.entity';

@Injectable()
export class ToolMaintenanceService {
  constructor(
    @InjectRepository(ToolMaintenance)
    private readonly toolMaintenanceRepository: Repository<ToolMaintenance>,
  ) {}

  findAll(): Promise<ToolMaintenance[]> {
    return this.toolMaintenanceRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<ToolMaintenance | null> {
    return this.toolMaintenanceRepository.findOne({ where: { id } });
  }
}
