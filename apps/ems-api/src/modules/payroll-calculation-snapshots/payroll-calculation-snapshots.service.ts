import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PayrollCalculationSnapshot } from './entities/payroll-calculation-snapshot.entity';

@Injectable()
export class PayrollCalculationSnapshotService {
  constructor(
    @InjectRepository(PayrollCalculationSnapshot)
    private readonly repository: Repository<PayrollCalculationSnapshot>,
  ) {}

  findByPayrollRecord(payrollRecordId: string): Promise<PayrollCalculationSnapshot | null> {
    return this.repository.findOne({ where: { payrollRecordId } });
  }
}
