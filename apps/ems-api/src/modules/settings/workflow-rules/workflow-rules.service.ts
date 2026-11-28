import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkflowRule } from './entities/workflow-rule.entity';

@Injectable()
export class WorkflowRuleService {
  constructor(
    @InjectRepository(WorkflowRule)
    private readonly workflowRuleRepository: Repository<WorkflowRule>,
  ) {}

  findAll(): Promise<WorkflowRule[]> {
    return this.workflowRuleRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<WorkflowRule | null> {
    return this.workflowRuleRepository.findOne({ where: { id } });
  }
}
