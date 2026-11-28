import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Budget } from './entities/budget.entity';

@Injectable()
export class BudgetService {
  constructor(
    @InjectRepository(Budget)
    private readonly budgetRepository: Repository<Budget>,
  ) {}

  findAll(): Promise<Budget[]> {
    return this.budgetRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Budget | null> {
    return this.budgetRepository.findOne({ where: { id } });
  }
}
