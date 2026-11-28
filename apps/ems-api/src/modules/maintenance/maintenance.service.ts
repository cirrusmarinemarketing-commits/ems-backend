import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MaintenanceSchedule } from './entities/maintenance-schedule.entity';

@Injectable()
export class MaintenanceScheduleService {
  constructor(
    @InjectRepository(MaintenanceSchedule)
    private readonly maintenanceScheduleRepository: Repository<MaintenanceSchedule>,
  ) {}

  findAll(): Promise<MaintenanceSchedule[]> {
    return this.maintenanceScheduleRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<MaintenanceSchedule | null> {
    return this.maintenanceScheduleRepository.findOne({ where: { id } });
  }
}
