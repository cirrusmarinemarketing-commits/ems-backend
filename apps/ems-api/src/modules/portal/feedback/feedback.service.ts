import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientFeedback } from './entities/client-feedback.entity';
import { CreateClientFeedbackDto } from './dto/create-client-feedback.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// No update()/remove() -- see entity comment: append-only in practice.
@Injectable()
export class ClientFeedbackService {
  constructor(
    @InjectRepository(ClientFeedback)
    private readonly feedbackRepository: Repository<ClientFeedback>,
  ) {}

  findAll(): Promise<ClientFeedback[]> {
    return this.feedbackRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<ClientFeedback | null> {
    return this.feedbackRepository.findOne({ where: { id } });
  }

  async create(dto: CreateClientFeedbackDto): Promise<ClientFeedback> {
    try {
      const entity = this.feedbackRepository.create(dto);
      return await this.feedbackRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
