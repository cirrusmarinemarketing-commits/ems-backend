import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationPreference } from './entities/notification-preference.entity';

@Injectable()
export class NotificationPreferenceService {
  constructor(
    @InjectRepository(NotificationPreference)
    private readonly notificationPreferenceRepository: Repository<NotificationPreference>,
  ) {}

  findAll(): Promise<NotificationPreference[]> {
    return this.notificationPreferenceRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<NotificationPreference | null> {
    return this.notificationPreferenceRepository.findOne({ where: { id } });
  }
}
