import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityLogEntry } from './entities/activity-log-entry.entity';

@Injectable()
export class ActivityLogEntryService {
  constructor(
    @InjectRepository(ActivityLogEntry)
    private readonly activityLogEntryRepository: Repository<ActivityLogEntry>,
  ) {}

  findAll(): Promise<ActivityLogEntry[]> {
    return this.activityLogEntryRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<ActivityLogEntry | null> {
    return this.activityLogEntryRepository.findOne({ where: { id } });
  }
}
