import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TrainingRecord } from './entities/training-record.entity';
import { attachUserNames } from '../../common/attach-user-name.util';

@Injectable()
export class TrainingRecordService {
  constructor(
    @InjectRepository(TrainingRecord)
    private readonly trainingRecordRepository: Repository<TrainingRecord>,
  ) {}

  private attachNames(rows: TrainingRecord[]): Promise<TrainingRecord[]> {
    return attachUserNames(
      this.trainingRecordRepository.manager,
      rows,
      (r) => r.trainerId,
      (r, name) => (r.trainerName = name),
      (r, nickname) => (r.trainerNickname = nickname),
    );
  }

  async findAll(): Promise<TrainingRecord[]> {
    const rows = await this.trainingRecordRepository.find({ order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }

  async findOne(id: string): Promise<TrainingRecord | null> {
    const row = await this.trainingRecordRepository.findOne({ where: { id } });
    if (!row) return null;
    const [withName] = await this.attachNames([row]);
    return withName;
  }
}
