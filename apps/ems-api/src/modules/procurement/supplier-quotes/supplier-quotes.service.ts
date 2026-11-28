import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupplierQuote } from './entities/supplier-quote.entity';
import { CreateSupplierQuoteDto } from './dto/create-supplier-quote.dto';
import { UpdateSupplierQuoteDto } from './dto/update-supplier-quote.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class SupplierQuoteService {
  constructor(
    @InjectRepository(SupplierQuote)
    private readonly supplierQuoteRepository: Repository<SupplierQuote>,
  ) {}

  findAll(): Promise<SupplierQuote[]> {
    return this.supplierQuoteRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<SupplierQuote | null> {
    return this.supplierQuoteRepository.findOne({ where: { id } });
  }

  async create(dto: CreateSupplierQuoteDto): Promise<SupplierQuote> {
    try {
      const entity = this.supplierQuoteRepository.create({
        ...dto,
        taxRate: dto.taxRate?.toString(),
        rating: dto.rating?.toString(),
      });
      return await this.supplierQuoteRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateSupplierQuoteDto): Promise<SupplierQuote | null> {
    try {
      await this.supplierQuoteRepository.update(
        { id },
        {
          ...dto,
          taxRate: dto.taxRate?.toString(),
          rating: dto.rating?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.supplierQuoteRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
