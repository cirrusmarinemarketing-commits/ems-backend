import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Client } from './entities/client.entity';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class ClientService {
  constructor(
    @InjectRepository(Client)
    private readonly clientRepository: Repository<Client>,
  ) {}

  // Clients page: sorted by name (not createdAt) so a near-duplicate name
  // lands next to its twin in the list -- there's no unique constraint on
  // name/email in crm.clients (confirmed against schema_dump_21.sql: only
  // the primary key and FKs), and none is being added here, per the task's
  // own instruction; this is the "let the user see it" mitigation instead.
  findAll(): Promise<Client[]> {
    return this.clientRepository.find({ order: { name: 'ASC' } });
  }

  findOne(id: string): Promise<Client | null> {
    return this.clientRepository.findOne({ where: { id } });
  }

  async create(dto: CreateClientDto, createdBy: string): Promise<Client> {
    try {
      const entity = this.clientRepository.create({
        ...dto,
        createdBy,
        dealValue: dto.dealValue?.toString(),
      });
      return await this.clientRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateClientDto): Promise<Client | null> {
    try {
      await this.clientRepository.update(
        { id },
        {
          ...dto,
          dealValue: dto.dealValue?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.clientRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
