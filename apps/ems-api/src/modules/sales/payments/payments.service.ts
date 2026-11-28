import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment } from './entities/payment.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// No update()/remove() -- sales.payments is append-only, enforced by
// trg_sales_payments_append_only (BEFORE UPDATE/DELETE, unconditionally
// rejects). A wrong entry is corrected with an offsetting POST, never
// edited -- see create-payment.dto.ts.
@Injectable()
export class PaymentService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
  ) {}

  findAll(): Promise<Payment[]> {
    return this.paymentRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Payment | null> {
    return this.paymentRepository.findOne({ where: { id } });
  }

  // sales.sync_invoice_status_from_payments (AFTER INSERT) recomputes the
  // parent invoice's status from SUM(sales.payments.amount) once this
  // commits -- no application-side status write happens here.
  async create(dto: CreatePaymentDto): Promise<Payment> {
    try {
      const entity = this.paymentRepository.create({
        ...dto,
        amount: dto.amount.toString(),
      });
      return await this.paymentRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
