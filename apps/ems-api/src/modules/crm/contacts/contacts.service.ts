import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contact } from './entities/contact.entity';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class ContactService {
  constructor(
    @InjectRepository(Contact)
    private readonly contactRepository: Repository<Contact>,
  ) {}

  findAll(): Promise<Contact[]> {
    return this.contactRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Contact | null> {
    return this.contactRepository.findOne({ where: { id } });
  }

  async create(dto: CreateContactDto): Promise<Contact> {
    try {
      const entity = this.contactRepository.create(dto);
      return await this.contactRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateContactDto): Promise<Contact | null> {
    try {
      await this.contactRepository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.contactRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
