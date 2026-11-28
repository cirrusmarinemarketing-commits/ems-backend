import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PayrollLineItem } from './entities/payroll-line-item.entity';
import { CreatePayrollLineItemDto } from './dto/create-payroll-line-item.dto';
import { PayrollRecord } from '../payroll/entities/payroll-record.entity';
import { rethrowDbError } from '../../common/db-error.util';

// Line items are only editable while the parent payroll record is still in
// draft/calculated -- once it moves to reviewed/approved/paid, the breakdown
// is part of the audited result and must stop changing even though nothing
// in the DB itself locks this table (only hr.payroll_records has the
// finalization guard trigger).
const EDITABLE_PARENT_STATUSES = ['draft', 'calculated'];

@Injectable()
export class PayrollLineItemService {
  constructor(
    @InjectRepository(PayrollLineItem)
    private readonly repository: Repository<PayrollLineItem>,
    @InjectRepository(PayrollRecord)
    private readonly payrollRecordRepository: Repository<PayrollRecord>,
  ) {}

  findAll(payrollRecordId?: string): Promise<PayrollLineItem[]> {
    return this.repository.find({
      where: payrollRecordId ? { payrollRecordId } : {},
      order: { createdAt: 'ASC' },
    });
  }

  findOne(id: string): Promise<PayrollLineItem | null> {
    return this.repository.findOne({ where: { id } });
  }

  private async assertParentEditable(payrollRecordId: string): Promise<PayrollRecord> {
    const parent = await this.payrollRecordRepository.findOne({ where: { id: payrollRecordId } });
    if (!parent) throw new NotFoundException(`PayrollRecord ${payrollRecordId} not found`);
    if (!EDITABLE_PARENT_STATUSES.includes(parent.status)) {
      throw new ConflictException(
        `payroll_records ${payrollRecordId} is ${parent.status}; line items can only be added while draft/calculated`,
      );
    }
    return parent;
  }

  async create(dto: CreatePayrollLineItemDto): Promise<PayrollLineItem> {
    await this.assertParentEditable(dto.payrollRecordId);
    const entity = this.repository.create({
      payrollRecordId: dto.payrollRecordId,
      componentId: dto.componentId ?? null,
      componentCodeSnapshot: dto.componentCodeSnapshot,
      componentNameSnapshot: dto.componentNameSnapshot,
      componentType: dto.componentType,
      amount: dto.amount.toString(),
      notes: dto.notes ?? null,
      createdBy: dto.createdBy,
    });
    try {
      return await this.repository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async remove(id: string): Promise<void> {
    const existing = await this.findOne(id);
    if (!existing) throw new NotFoundException(`PayrollLineItem ${id} not found`);
    await this.assertParentEditable(existing.payrollRecordId);
    try {
      await this.repository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
