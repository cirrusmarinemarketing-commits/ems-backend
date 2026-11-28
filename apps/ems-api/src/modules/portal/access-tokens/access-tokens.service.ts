import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientAccessToken } from './entities/client-access-token.entity';
import { CreateClientAccessTokenDto } from './dto/create-client-access-token.dto';
import { UpdateClientAccessTokenDto } from './dto/update-client-access-token.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class ClientAccessTokenService {
  constructor(
    @InjectRepository(ClientAccessToken)
    private readonly tokenRepository: Repository<ClientAccessToken>,
  ) {}

  findAll(): Promise<ClientAccessToken[]> {
    return this.tokenRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<ClientAccessToken | null> {
    return this.tokenRepository.findOne({ where: { id } });
  }

  async create(dto: CreateClientAccessTokenDto): Promise<ClientAccessToken> {
    try {
      const entity = this.tokenRepository.create(dto);
      return await this.tokenRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateClientAccessTokenDto): Promise<ClientAccessToken | null> {
    try {
      await this.tokenRepository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // portal.client_feedback.access_token_id is ON DELETE CASCADE -- deleting
  // a token also deletes any feedback submitted through it.
  async remove(id: string): Promise<void> {
    try {
      await this.tokenRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
