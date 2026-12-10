import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { PayrollRecord } from './entities/payroll-record.entity';
import { CreatePayrollRecordDto } from './dto/create-payroll-record.dto';
import { UpdatePayrollRecordDto } from './dto/update-payroll-record.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { attachUserNames } from '../../common/attach-user-name.util';

export interface FindPayrollRecordsQuery {
  employeeId?: string;
  payrollPeriodId?: string;
  status?: string;
}

function toNumericField(value: number | undefined): string | undefined {
  return value === undefined ? undefined : value.toString();
}

@Injectable()
export class PayrollRecordService {
  constructor(
    @InjectRepository(PayrollRecord)
    private readonly payrollRecordRepository: Repository<PayrollRecord>,
  ) {}

  private attachNames(rows: PayrollRecord[]): Promise<PayrollRecord[]> {
    return attachUserNames(
      this.payrollRecordRepository.manager,
      rows,
      (r) => r.employeeId,
      (r, name) => (r.employeeName = name as string),
      (r, nickname) => (r.employeeNickname = nickname),
    );
  }

  async findAll(query: FindPayrollRecordsQuery = {}): Promise<PayrollRecord[]> {
    const where: FindOptionsWhere<PayrollRecord> = {};
    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.payrollPeriodId) where.payrollPeriodId = query.payrollPeriodId;
    if (query.status) where.status = query.status;
    const rows = await this.payrollRecordRepository.find({ where, order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }

  async findOne(id: string): Promise<PayrollRecord | null> {
    const row = await this.payrollRecordRepository.findOne({ where: { id } });
    if (!row) return null;
    const [withName] = await this.attachNames([row]);
    return withName;
  }

  private async getOrThrow(id: string): Promise<PayrollRecord> {
    const record = await this.findOne(id);
    if (!record) throw new NotFoundException(`PayrollRecord ${id} not found`);
    return record;
  }

  async create(dto: CreatePayrollRecordDto): Promise<PayrollRecord> {
    const entity = this.payrollRecordRepository.create({
      employeeId: dto.employeeId,
      department: dto.department ?? null,
      role: dto.role ?? null,
      payPeriodStart: dto.payPeriodStart,
      payPeriodEnd: dto.payPeriodEnd,
      payDate: dto.payDate,
      payType: dto.payType,
      basicPay: dto.basicPay.toString(),
      overtime: toNumericField(dto.overtime) ?? null,
      bonus: toNumericField(dto.bonus) ?? null,
      commission: toNumericField(dto.commission) ?? null,
      allowances: toNumericField(dto.allowances) ?? null,
      taxDeduction: toNumericField(dto.taxDeduction) ?? null,
      socialSecurity: toNumericField(dto.socialSecurity) ?? null,
      healthInsurance: toNumericField(dto.healthInsurance) ?? null,
      otherDeductions: toNumericField(dto.otherDeductions) ?? null,
      hoursWorked: toNumericField(dto.hoursWorked) ?? null,
      hourlyRate: toNumericField(dto.hourlyRate) ?? null,
      notes: dto.notes ?? null,
      payrollPeriodId: dto.payrollPeriodId ?? null,
      adjustsRecordId: dto.adjustsRecordId ?? null,
      createdBy: dto.createdBy,
    });
    let saved: PayrollRecord;
    try {
      saved = await this.payrollRecordRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
    const [withName] = await this.attachNames([saved]);
    return withName;
  }

  async update(id: string, dto: UpdatePayrollRecordDto): Promise<PayrollRecord> {
    const current = await this.getOrThrow(id);
    if (current.status === 'approved' || current.status === 'paid') {
      throw new ConflictException(
        `payroll_records ${id} is ${current.status} and frozen; insert an adjustment record instead (adjustsRecordId)`,
      );
    }
    try {
      await this.payrollRecordRepository.update(id, {
        ...(dto.department !== undefined ? { department: dto.department } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.basicPay !== undefined ? { basicPay: dto.basicPay.toString() } : {}),
        ...(dto.overtime !== undefined ? { overtime: dto.overtime.toString() } : {}),
        ...(dto.bonus !== undefined ? { bonus: dto.bonus.toString() } : {}),
        ...(dto.commission !== undefined ? { commission: dto.commission.toString() } : {}),
        ...(dto.allowances !== undefined ? { allowances: dto.allowances.toString() } : {}),
        ...(dto.taxDeduction !== undefined ? { taxDeduction: dto.taxDeduction.toString() } : {}),
        ...(dto.socialSecurity !== undefined ? { socialSecurity: dto.socialSecurity.toString() } : {}),
        ...(dto.healthInsurance !== undefined ? { healthInsurance: dto.healthInsurance.toString() } : {}),
        ...(dto.otherDeductions !== undefined ? { otherDeductions: dto.otherDeductions.toString() } : {}),
        ...(dto.hoursWorked !== undefined ? { hoursWorked: dto.hoursWorked.toString() } : {}),
        ...(dto.hourlyRate !== undefined ? { hourlyRate: dto.hourlyRate.toString() } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async remove(id: string): Promise<void> {
    const current = await this.getOrThrow(id);
    if (current.status !== 'draft') {
      throw new ConflictException(`payroll_records ${id} is ${current.status}; only draft records can be deleted`);
    }
    try {
      await this.payrollRecordRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  // draft/calculating -> calculated. Used both by a single-record recompute
  // and by hr.payroll_periods' bulk "calculate" action.
  async markCalculated(id: string): Promise<PayrollRecord> {
    await this.getOrThrow(id);
    try {
      await this.payrollRecordRepository.update(id, { status: 'calculated' });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async review(id: string, reviewedBy: string): Promise<PayrollRecord> {
    const current = await this.getOrThrow(id);
    if (current.status !== 'calculated') {
      throw new ConflictException(`payroll_records ${id} is ${current.status}; only calculated records can be reviewed`);
    }
    try {
      await this.payrollRecordRepository.update(id, { status: 'reviewed', reviewedAt: new Date(), reviewedBy });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  async approve(id: string, approvedBy: string): Promise<PayrollRecord> {
    const current = await this.getOrThrow(id);
    if (current.status !== 'reviewed') {
      throw new ConflictException(`payroll_records ${id} is ${current.status}; only reviewed records can be approved`);
    }
    try {
      await this.payrollRecordRepository.update(id, { status: 'approved', approvedAt: new Date(), approvedBy });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  // hr.guard_payroll_finalization() is the real authority here: once
  // 'approved', it accepts a transition ONLY to 'paid' and rejects any other
  // field changing in the same statement (see schema.sql §31).
  async markPaid(id: string): Promise<PayrollRecord> {
    const current = await this.getOrThrow(id);
    if (current.status !== 'approved') {
      throw new ConflictException(`payroll_records ${id} is ${current.status}; only approved records can be marked paid`);
    }
    try {
      await this.payrollRecordRepository.update(id, { status: 'paid', paidAt: new Date() });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }
}
