import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KpiGoal } from './entities/kpi-goal.entity';

@Injectable()
export class KpiGoalService {
  constructor(
    @InjectRepository(KpiGoal)
    private readonly kpiGoalRepository: Repository<KpiGoal>,
  ) {}

  findAll(): Promise<KpiGoal[]> {
    return this.kpiGoalRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<KpiGoal | null> {
    return this.kpiGoalRepository.findOne({ where: { id } });
  }
}
