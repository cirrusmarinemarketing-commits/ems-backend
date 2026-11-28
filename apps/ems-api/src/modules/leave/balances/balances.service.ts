import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeaveBalance } from './entities/leave-balance.entity';

@Injectable()
export class LeaveBalanceService {
  constructor(
    @InjectRepository(LeaveBalance)
    private readonly leaveBalanceRepository: Repository<LeaveBalance>,
  ) {}

  findAll(): Promise<LeaveBalance[]> {
    return this.leaveBalanceRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<LeaveBalance | null> {
    return this.leaveBalanceRepository.findOne({ where: { id } });
  }
}
