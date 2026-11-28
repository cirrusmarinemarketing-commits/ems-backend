import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { PayrollPolicySetting } from './entities/payroll-policy-setting.entity';
import { CreatePayrollPolicySettingDto } from './dto/create-payroll-policy-setting.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { toBangkokDateKey } from '../../common/bangkok-time.util';

@Injectable()
export class PayrollPolicyService {
  constructor(
    @InjectRepository(PayrollPolicySetting)
    private readonly repository: Repository<PayrollPolicySetting>,
  ) {}

  findAll(): Promise<PayrollPolicySetting[]> {
    return this.repository.find({ order: { effectiveDate: 'DESC' } });
  }

  findOne(id: string): Promise<PayrollPolicySetting | null> {
    return this.repository.findOne({ where: { id } });
  }

  // "Current" as of a given date (defaults to today) = the row with the
  // latest effective_date <= that date. Used by the payroll calculation
  // engine to resolve which policy version applies to a given period.
  // [Fix check-in/check-out audit findings] Default changed from UTC-today
  // to Bangkok-today (toBangkokDateKey) -- see WorkingScheduleService.findAsOf's
  // own comment for the full reasoning; the same fix, applied identically
  // to all three `findAsOf()`-shaped services the audit found.
  findAsOf(asOfDate: string = toBangkokDateKey(new Date())): Promise<PayrollPolicySetting | null> {
    return this.repository.findOne({
      where: { effectiveDate: LessThanOrEqual(asOfDate) },
      order: { effectiveDate: 'DESC' },
    });
  }

  async create(dto: CreatePayrollPolicySettingDto): Promise<PayrollPolicySetting> {
    const entity = this.repository.create({
      effectiveDate: dto.effectiveDate,
      socialSecurityEmployeeRate: dto.socialSecurityEmployeeRate?.toString() ?? null,
      socialSecurityEmployerRate: dto.socialSecurityEmployerRate?.toString() ?? null,
      socialSecuritySalaryCap: dto.socialSecuritySalaryCap?.toString() ?? null,
      socialSecurityEligibleEmploymentTypes: dto.socialSecurityEligibleEmploymentTypes ?? ['full_time'],
      overtimeRateMultiplier: dto.overtimeRateMultiplier?.toString() ?? null,
      notes: dto.notes ?? null,
      createdBy: dto.createdBy,
    });
    try {
      return await this.repository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
