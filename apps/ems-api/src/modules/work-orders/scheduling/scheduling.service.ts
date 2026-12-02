import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ScheduledJob } from './entities/scheduled-job.entity';
import { CreateScheduledJobDto } from './dto/create-scheduled-job.dto';
import { UpdateScheduledJobDto } from './dto/update-scheduled-job.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class ScheduledJobService {
  constructor(
    @InjectRepository(ScheduledJob)
    private readonly scheduledJobRepository: Repository<ScheduledJob>,
  ) {}

  findAll(): Promise<ScheduledJob[]> {
    return this.scheduledJobRepository.find({ order: { createdAt: 'DESC' } });
  }

  findByIds(ids: string[]): Promise<ScheduledJob[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.scheduledJobRepository.find({
      where: { id: In(ids) },
      order: { createdAt: 'DESC' },
    });
  }

  findOne(id: string): Promise<ScheduledJob | null> {
    return this.scheduledJobRepository.findOne({ where: { id } });
  }

  async create(dto: CreateScheduledJobDto): Promise<ScheduledJob> {
    try {
      const entity = this.scheduledJobRepository.create(dto);
      return await this.scheduledJobRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateScheduledJobDto): Promise<ScheduledJob | null> {
    try {
      await this.scheduledJobRepository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // operations.technician_reports.scheduled_job_id is ON DELETE SET NULL,
  // and operations.scheduled_job_assignees is ON DELETE CASCADE -- deleting
  // a scheduled job never orphans a report, it just clears the reference;
  // any assignee rows go with it.
  async remove(id: string): Promise<void> {
    try {
      await this.scheduledJobRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
