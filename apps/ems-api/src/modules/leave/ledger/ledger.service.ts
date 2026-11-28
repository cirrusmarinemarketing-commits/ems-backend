import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeaveBalanceAdjustment } from './entities/leave-balance-adjustment.entity';

@Injectable()
export class LeaveBalanceAdjustmentService {
  constructor(
    @InjectRepository(LeaveBalanceAdjustment)
    private readonly leaveBalanceAdjustmentRepository: Repository<LeaveBalanceAdjustment>,
  ) {}

  findAll(): Promise<LeaveBalanceAdjustment[]> {
    return this.leaveBalanceAdjustmentRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<LeaveBalanceAdjustment | null> {
    return this.leaveBalanceAdjustmentRepository.findOne({ where: { id } });
  }
}
