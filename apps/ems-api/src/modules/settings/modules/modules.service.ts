import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemModule } from './entities/system-module.entity';

@Injectable()
export class SystemModuleService {
  constructor(
    @InjectRepository(SystemModule)
    private readonly systemModuleRepository: Repository<SystemModule>,
  ) {}

  findAll(): Promise<SystemModule[]> {
    return this.systemModuleRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<SystemModule | null> {
    return this.systemModuleRepository.findOne({ where: { id } });
  }
}
