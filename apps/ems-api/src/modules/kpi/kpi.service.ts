import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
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

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] Self-scoping for non-elevated callers: their OWN assigned
  // goals, plus unassigned (company/department-wide, assignedTo IS NULL)
  // goals -- those have no individual owner, so they are not someone
  // else's personal data.
  findAllForAssigneeOrUnassigned(assignedTo: string): Promise<KpiGoal[]> {
    return this.kpiGoalRepository.find({
      where: [{ assignedTo }, { assignedTo: IsNull() }],
      order: { createdAt: 'DESC' },
    });
  }
}
