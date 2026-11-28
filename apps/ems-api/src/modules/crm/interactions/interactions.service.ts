import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Interaction } from './entities/interaction.entity';
import { CreateInteractionDto } from './dto/create-interaction.dto';
import { UpdateInteractionDto } from './dto/update-interaction.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// No app-layer logic recomputes crm.clients.last_contact_date/
// next_follow_up_date -- crm.interactions_after_change (AFTER INSERT OR
// UPDATE OR DELETE trigger) does that on every write here, by full
// recomputation from crm.interactions, per DATABASE_V3.md §10/§29. This
// service only ever writes to crm.interactions itself.
@Injectable()
export class InteractionService {
  constructor(
    @InjectRepository(Interaction)
    private readonly interactionRepository: Repository<Interaction>,
  ) {}

  findAll(): Promise<Interaction[]> {
    return this.interactionRepository.find({ order: { occurredOn: 'DESC' } });
  }

  findOne(id: string): Promise<Interaction | null> {
    return this.interactionRepository.findOne({ where: { id } });
  }

  async create(dto: CreateInteractionDto): Promise<Interaction> {
    try {
      const entity = this.interactionRepository.create(dto);
      return await this.interactionRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateInteractionDto): Promise<Interaction | null> {
    try {
      await this.interactionRepository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.interactionRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
