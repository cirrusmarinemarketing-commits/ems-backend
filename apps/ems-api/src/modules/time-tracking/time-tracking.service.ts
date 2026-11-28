import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TimeEntry } from './entities/time-entry.entity';

@Injectable()
export class TimeEntryService {
  constructor(
    @InjectRepository(TimeEntry)
    private readonly timeEntryRepository: Repository<TimeEntry>,
  ) {}

  findAll(): Promise<TimeEntry[]> {
    return this.timeEntryRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<TimeEntry | null> {
    return this.timeEntryRepository.findOne({ where: { id } });
  }
}
