import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SafetyIncident } from './entities/safety-incident.entity';

@Injectable()
export class SafetyIncidentService {
  constructor(
    @InjectRepository(SafetyIncident)
    private readonly safetyIncidentRepository: Repository<SafetyIncident>,
  ) {}

  findAll(): Promise<SafetyIncident[]> {
    return this.safetyIncidentRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<SafetyIncident | null> {
    return this.safetyIncidentRepository.findOne({ where: { id } });
  }
}
