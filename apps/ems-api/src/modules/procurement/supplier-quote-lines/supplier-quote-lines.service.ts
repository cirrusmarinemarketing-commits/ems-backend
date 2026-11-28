import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupplierQuoteLine } from './entities/supplier-quote-line.entity';
import { CreateSupplierQuoteLineDto } from './dto/create-supplier-quote-line.dto';
import { UpdateSupplierQuoteLineDto } from './dto/update-supplier-quote-line.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class SupplierQuoteLineService {
  constructor(
    @InjectRepository(SupplierQuoteLine)
    private readonly lineRepository: Repository<SupplierQuoteLine>,
  ) {}

  findAll(): Promise<SupplierQuoteLine[]> {
    return this.lineRepository.find();
  }

  findOne(id: string): Promise<SupplierQuoteLine | null> {
    return this.lineRepository.findOne({ where: { id } });
  }

  async create(dto: CreateSupplierQuoteLineDto): Promise<SupplierQuoteLine> {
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

  async update(id: string, dto: UpdateSupplierQuoteLineDto): Promise<SupplierQuoteLine | null> {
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
