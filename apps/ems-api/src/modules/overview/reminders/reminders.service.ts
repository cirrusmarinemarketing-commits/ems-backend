import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reminder } from './entities/reminder.entity';

@Injectable()
export class ReminderService {
  constructor(
    @InjectRepository(Reminder)
    private readonly reminderRepository: Repository<Reminder>,
  ) {}

  findAll(): Promise<Reminder[]> {
    return this.reminderRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Reminder | null> {
    return this.reminderRepository.findOne({ where: { id } });
  }
}
