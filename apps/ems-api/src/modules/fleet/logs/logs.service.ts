import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VehicleLog } from './entities/vehicle-log.entity';

@Injectable()
export class VehicleLogService {
  constructor(
    @InjectRepository(VehicleLog)
    private readonly vehicleLogRepository: Repository<VehicleLog>,
  ) {}

  findAll(): Promise<VehicleLog[]> {
    return this.vehicleLogRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<VehicleLog | null> {
    return this.vehicleLogRepository.findOne({ where: { id } });
  }
}
