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

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224
  // -- Finding 4] Self-service listing, used when the caller lacks the
  // elevated leave.approve tier -- see balances.controller.ts.
  findAllForEmployee(employeeId: string): Promise<LeaveBalance[]> {
    return this.leaveBalanceRepository.find({ where: { employeeId }, order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<LeaveBalance | null> {
    return this.leaveBalanceRepository.findOne({ where: { id } });
  }
}
