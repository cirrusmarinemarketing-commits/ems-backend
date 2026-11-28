import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contract } from './entities/contract.entity';

@Injectable()
export class ContractService {
  constructor(
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
  ) {}

  findAll(): Promise<Contract[]> {
    return this.contractRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Contract | null> {
    return this.contractRepository.findOne({ where: { id } });
  }
}
