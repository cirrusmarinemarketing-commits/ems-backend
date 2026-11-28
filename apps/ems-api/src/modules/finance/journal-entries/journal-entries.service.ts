import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JournalEntry } from './entities/journal-entry.entity';

@Injectable()
export class JournalEntryService {
  constructor(
    @InjectRepository(JournalEntry)
    private readonly journalEntryRepository: Repository<JournalEntry>,
  ) {}

  findAll(): Promise<JournalEntry[]> {
    return this.journalEntryRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<JournalEntry | null> {
    return this.journalEntryRepository.findOne({ where: { id } });
  }
}
