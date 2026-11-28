import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tool } from './entities/tool.entity';

@Injectable()
export class ToolService {
  constructor(
    @InjectRepository(Tool)
    private readonly toolRepository: Repository<Tool>,
  ) {}

  findAll(): Promise<Tool[]> {
    return this.toolRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Tool | null> {
    return this.toolRepository.findOne({ where: { id } });
  }
}
