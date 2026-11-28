import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { WorkingSchedule } from './entities/working-schedule.entity';
import { CreateWorkingScheduleDto } from './dto/create-working-schedule.dto';
import { rethrowDbError } from '../../common/db-error.util';
import { toBangkokDateKey } from '../../common/bangkok-time.util';

@Injectable()
export class WorkingScheduleService {
  constructor(
    @InjectRepository(WorkingSchedule)
    private readonly repository: Repository<WorkingSchedule>,
  ) {}

  findAll(employeeId?: string): Promise<WorkingSchedule[]> {
    return this.repository.find({
      where: employeeId ? { employeeId } : {},
      order: { effectiveDate: 'DESC' },
    });
  }

  findOne(id: string): Promise<WorkingSchedule | null> {
    return this.repository.findOne({ where: { id } });
  }

  // "Current" as of a given date = the row with the latest effective_date
  // <= that date (defaults to today) -- same resolution as compensation.
  // [Fix check-in/check-out audit findings] Default was UTC-today
  // (`new Date().toISOString().slice(0, 10)`), inconsistent with this
  // codebase's own Bangkok-day convention used everywhere else a "today"
  // is computed (toBangkokDateKey) -- confirmed live every real call site
  // in the actual check-in/out/OT flow already passes an explicit
  // Bangkok-derived date and never relied on this default; it was only
  // reachable through this service's own `GET /working-schedules/current`
  // when its `asOfDate` query param is omitted.
  findAsOf(employeeId: string, asOfDate: string = toBangkokDateKey(new Date())): Promise<WorkingSchedule | null> {
    return this.repository.findOne({
      where: { employeeId, effectiveDate: LessThanOrEqual(asOfDate) },
      order: { effectiveDate: 'DESC' },
    });
  }

  async create(dto: CreateWorkingScheduleDto): Promise<WorkingSchedule> {
    const entity = this.repository.create({
      employeeId: dto.employeeId,
      workingDaysPerWeek: dto.workingDaysPerWeek,
      hoursPerDay: dto.hoursPerDay.toString(),
      startTime: dto.startTime ?? null,
      endTime: dto.endTime ?? null,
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
