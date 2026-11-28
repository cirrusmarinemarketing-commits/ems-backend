import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QuoteRequest } from './entities/quote-request.entity';
import { CreateQuoteRequestDto } from './dto/create-quote-request.dto';
import { UpdateQuoteRequestDto } from './dto/update-quote-request.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class QuoteRequestService {
  constructor(
    @InjectRepository(QuoteRequest)
    private readonly quoteRequestRepository: Repository<QuoteRequest>,
  ) {}

  findAll(): Promise<QuoteRequest[]> {
    return this.quoteRequestRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<QuoteRequest | null> {
    return this.quoteRequestRepository.findOne({ where: { id } });
  }

  async create(dto: CreateQuoteRequestDto): Promise<QuoteRequest> {
    try {
      const entity = this.quoteRequestRepository.create(dto);
      return await this.quoteRequestRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateQuoteRequestDto): Promise<QuoteRequest | null> {
    try {
      await this.quoteRequestRepository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.quoteRequestRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
