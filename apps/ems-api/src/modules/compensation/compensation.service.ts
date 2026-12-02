import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThanOrEqual, Repository } from 'typeorm';
import { Compensation } from './entities/compensation.entity';
import { CreateCompensationDto } from './dto/create-compensation.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { toBangkokDateKey } from '../../common/bangkok-time.util';

@Injectable()
export class CompensationService {
  constructor(
    @InjectRepository(Compensation)
    private readonly repository: Repository<Compensation>,
  ) {}

  findAll(employeeId?: string): Promise<Compensation[]> {
    return this.repository.find({
      where: employeeId ? { employeeId } : {},
      order: { effectiveDate: 'DESC' },
    });
  }

  findOne(id: string): Promise<Compensation | null> {
    return this.repository.findOne({ where: { id } });
  }

  // "Current" as of a given date = the row with the latest effective_date
  // <= that date (defaults to today). Used both by the employee-facing "my
  // compensation" view and by the payroll calculation engine.
  // [Fix check-in/check-out audit findings] Default changed from UTC-today
  // to Bangkok-today (toBangkokDateKey) -- see WorkingScheduleService.findAsOf's
  // own comment for the full reasoning.
  findAsOf(employeeId: string, asOfDate: string = toBangkokDateKey(new Date())): Promise<Compensation | null> {
    return this.repository.findOne({
      where: { employeeId, effectiveDate: LessThanOrEqual(asOfDate) },
      order: { effectiveDate: 'DESC' },
    });
  }

  // [Employee Salary Data Migration, Backend API and Authorization,
  // claude_prompt.txt] Batched version of findAsOf() for the Payroll
  // Management employee-listing route -- one query for every employee's
  // current compensation (same "latest effective_date <= asOfDate" rule),
  // picked per employee in memory, instead of N findAsOf() round trips.
  async findCurrentForEmployees(
    employeeIds: string[],
    asOfDate: string = toBangkokDateKey(new Date()),
  ): Promise<Map<string, Compensation>> {
    const result = new Map<string, Compensation>();
    if (employeeIds.length === 0) return result;
    const rows = await this.repository.find({
      where: { employeeId: In(employeeIds), effectiveDate: LessThanOrEqual(asOfDate) },
      order: { effectiveDate: 'DESC' },
    });
    for (const row of rows) {
      if (!result.has(row.employeeId)) result.set(row.employeeId, row);
    }
    return result;
  }

  async create(dto: CreateCompensationDto): Promise<Compensation> {
    const entity = this.repository.create({
      employeeId: dto.employeeId,
      compensationType: dto.compensationType,
      baseSalary: dto.baseSalary.toString(),
      paymentFrequency: dto.paymentFrequency ?? 'monthly',
      effectiveDate: dto.effectiveDate,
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
