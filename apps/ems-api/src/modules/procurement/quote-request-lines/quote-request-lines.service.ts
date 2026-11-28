import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QuoteRequestLine } from './entities/quote-request-line.entity';
import { CreateQuoteRequestLineDto } from './dto/create-quote-request-line.dto';
import { UpdateQuoteRequestLineDto } from './dto/update-quote-request-line.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class QuoteRequestLineService {
  constructor(
    @InjectRepository(QuoteRequestLine)
    private readonly lineRepository: Repository<QuoteRequestLine>,
  ) {}

  findAll(): Promise<QuoteRequestLine[]> {
    return this.lineRepository.find();
  }

  findOne(id: string): Promise<QuoteRequestLine | null> {
    return this.lineRepository.findOne({ where: { id } });
  }

  async create(dto: CreateQuoteRequestLineDto): Promise<QuoteRequestLine> {
    try {
      const entity = this.lineRepository.create({
        ...dto,
        quantity: dto.quantity.toString(),
        targetPrice: dto.targetPrice?.toString(),
      });
      return await this.lineRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateQuoteRequestLineDto): Promise<QuoteRequestLine | null> {
    try {
      await this.lineRepository.update(
        { id },
        {
          ...dto,
          quantity: dto.quantity?.toString(),
          targetPrice: dto.targetPrice?.toString(),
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
