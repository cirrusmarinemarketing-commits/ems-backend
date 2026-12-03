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

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224
  // -- Finding 4] Self-service listing, used when the caller lacks the
  // elevated leave.approve tier -- see ledger.controller.ts.
  findAllForEmployee(employeeId: string): Promise<LeaveBalanceAdjustment[]> {
    return this.leaveBalanceAdjustmentRepository.find({ where: { employeeId }, order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<LeaveBalanceAdjustment | null> {
    return this.leaveBalanceAdjustmentRepository.findOne({ where: { id } });
  }
}
