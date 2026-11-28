import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QcInspection } from './entities/qc-inspection.entity';

@Injectable()
export class QcInspectionService {
  constructor(
    @InjectRepository(QcInspection)
    private readonly qcInspectionRepository: Repository<QcInspection>,
  ) {}

  findAll(): Promise<QcInspection[]> {
    return this.qcInspectionRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<QcInspection | null> {
    return this.qcInspectionRepository.findOne({ where: { id } });
  }
}
