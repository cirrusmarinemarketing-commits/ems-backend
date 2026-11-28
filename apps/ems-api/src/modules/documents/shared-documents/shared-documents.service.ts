import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SharedDocument } from './entities/shared-document.entity';

@Injectable()
export class SharedDocumentService {
  constructor(
    @InjectRepository(SharedDocument)
    private readonly sharedDocumentRepository: Repository<SharedDocument>,
  ) {}

  findAll(): Promise<SharedDocument[]> {
    return this.sharedDocumentRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<SharedDocument | null> {
    return this.sharedDocumentRepository.findOne({ where: { id } });
  }
}
