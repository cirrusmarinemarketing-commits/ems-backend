import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PettyCashEntry } from './entities/petty-cash-entry.entity';

@Injectable()
export class PettyCashEntryService {
  constructor(
    @InjectRepository(PettyCashEntry)
    private readonly pettyCashEntryRepository: Repository<PettyCashEntry>,
  ) {}

  findAll(): Promise<PettyCashEntry[]> {
    return this.pettyCashEntryRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<PettyCashEntry | null> {
    return this.pettyCashEntryRepository.findOne({ where: { id } });
  }
}
