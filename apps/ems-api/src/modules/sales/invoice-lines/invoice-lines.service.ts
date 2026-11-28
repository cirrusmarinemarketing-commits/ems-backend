import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InvoiceLine } from './entities/invoice-line.entity';
import { CreateInvoiceLineDto } from './dto/create-invoice-line.dto';
import { UpdateInvoiceLineDto } from './dto/update-invoice-line.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class InvoiceLineService {
  constructor(
    @InjectRepository(InvoiceLine)
    private readonly lineRepository: Repository<InvoiceLine>,
  ) {}

  findAll(): Promise<InvoiceLine[]> {
    return this.lineRepository.find({ order: { sortOrder: 'ASC' } });
  }

  findOne(id: string): Promise<InvoiceLine | null> {
    return this.lineRepository.findOne({ where: { id } });
  }

  async create(dto: CreateInvoiceLineDto): Promise<InvoiceLine> {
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

  async update(id: string, dto: UpdateInvoiceLineDto): Promise<InvoiceLine | null> {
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
