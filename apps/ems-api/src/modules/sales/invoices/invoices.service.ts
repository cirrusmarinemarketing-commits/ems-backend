import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Invoice } from './entities/invoice.entity';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class InvoiceService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
  ) {}

  findAll(): Promise<Invoice[]> {
    return this.invoiceRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Invoice | null> {
    return this.invoiceRepository.findOne({ where: { id } });
  }

  async create(dto: CreateInvoiceDto): Promise<Invoice> {
    try {
      const entity = this.invoiceRepository.create({
        ...dto,
        discountValue: dto.discountValue?.toString(),
        taxRate: dto.taxRate?.toString(),
      });
      return await this.invoiceRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateInvoiceDto): Promise<Invoice | null> {
    try {
      await this.invoiceRepository.update(
        { id },
        {
          ...dto,
          discountValue: dto.discountValue?.toString(),
          taxRate: dto.taxRate?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // sales.payments.invoice_id is ON DELETE RESTRICT -- deleting an invoice
  // that already has payment history fails with a 409, not a silent
  // cascade of financial records.
  async remove(id: string): Promise<void> {
    try {
      await this.invoiceRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
