import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PayrollCalculationSnapshot } from './entities/payroll-calculation-snapshot.entity';
import { PayrollRecord } from '../payroll/entities/payroll-record.entity';

@Injectable()
export class PayrollCalculationSnapshotService {
  constructor(
    @InjectRepository(PayrollCalculationSnapshot)
    private readonly repository: Repository<PayrollCalculationSnapshot>,
    @InjectRepository(PayrollRecord)
    private readonly payrollRecordRepository: Repository<PayrollRecord>,
  ) {}

  findByPayrollRecord(payrollRecordId: string): Promise<PayrollCalculationSnapshot | null> {
    return this.repository.findOne({ where: { payrollRecordId } });
  }

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224
  // -- Finding 4] A snapshot carries no employeeId of its own; ownership
  // is always via its parent PayrollRecord -- same pattern as
  // PayrollLineItemService.getParentEmployeeId.
  async getParentEmployeeId(payrollRecordId: string): Promise<string | null> {
    const parent = await this.payrollRecordRepository.findOne({
      where: { id: payrollRecordId },
      select: ['employeeId'],
    });
    return parent?.employeeId ?? null;
  }
}
