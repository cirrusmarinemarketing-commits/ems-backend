import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RecurringInvoiceTemplate } from './entities/recurring-invoice-template.entity';
import { CreateRecurringTemplateDto } from './dto/create-recurring-template.dto';
import { UpdateRecurringTemplateDto } from './dto/update-recurring-template.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class RecurringTemplateService {
  constructor(
    @InjectRepository(RecurringInvoiceTemplate)
    private readonly templateRepository: Repository<RecurringInvoiceTemplate>,
  ) {}

  findAll(): Promise<RecurringInvoiceTemplate[]> {
    return this.templateRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<RecurringInvoiceTemplate | null> {
    return this.templateRepository.findOne({ where: { id } });
  }

  async create(dto: CreateRecurringTemplateDto): Promise<RecurringInvoiceTemplate> {
    try {
      const entity = this.templateRepository.create({
        ...dto,
        taxRate: dto.taxRate?.toString(),
      });
      return await this.templateRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateRecurringTemplateDto): Promise<RecurringInvoiceTemplate | null> {
    try {
      await this.templateRepository.update(
        { id },
        {
          ...dto,
          taxRate: dto.taxRate?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.templateRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
