import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RecurringTemplateLine } from './entities/recurring-template-line.entity';
import { CreateRecurringTemplateLineDto } from './dto/create-recurring-template-line.dto';
import { UpdateRecurringTemplateLineDto } from './dto/update-recurring-template-line.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class RecurringTemplateLineService {
  constructor(
    @InjectRepository(RecurringTemplateLine)
    private readonly lineRepository: Repository<RecurringTemplateLine>,
  ) {}

  findAll(): Promise<RecurringTemplateLine[]> {
    return this.lineRepository.find({ order: { sortOrder: 'ASC' } });
  }

  findOne(id: string): Promise<RecurringTemplateLine | null> {
    return this.lineRepository.findOne({ where: { id } });
  }

  async create(dto: CreateRecurringTemplateLineDto): Promise<RecurringTemplateLine> {
    try {
      const entity = this.lineRepository.create({
        ...dto,
        quantity: dto.quantity.toString(),
        unitPrice: dto.unitPrice.toString(),
      });
      return await this.lineRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateRecurringTemplateLineDto): Promise<RecurringTemplateLine | null> {
    try {
      await this.lineRepository.update(
        { id },
        {
          ...dto,
          quantity: dto.quantity?.toString(),
          unitPrice: dto.unitPrice?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.lineRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
