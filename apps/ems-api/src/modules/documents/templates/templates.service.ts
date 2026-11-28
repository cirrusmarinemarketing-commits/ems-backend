import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DocTemplate } from './entities/doc-template.entity';

@Injectable()
export class DocTemplateService {
  constructor(
    @InjectRepository(DocTemplate)
    private readonly docTemplateRepository: Repository<DocTemplate>,
  ) {}

  findAll(): Promise<DocTemplate[]> {
    return this.docTemplateRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<DocTemplate | null> {
    return this.docTemplateRepository.findOne({ where: { id } });
  }
}
