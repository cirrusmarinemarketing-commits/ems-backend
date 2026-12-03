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

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] A reminder is a personal to-do created by and for its own
  // creator -- unconditionally self-scoped, same rationale as notifications.
  findAllForCreator(createdBy: string): Promise<Reminder[]> {
    return this.reminderRepository.find({ where: { createdBy }, order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Reminder | null> {
    return this.reminderRepository.findOne({ where: { id } });
  }
}
