import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PayrollComponent } from './entities/payroll-component.entity';
import { CreatePayrollComponentDto } from './dto/create-payroll-component.dto';
import { UpdatePayrollComponentDto } from './dto/update-payroll-component.dto';
import { rethrowDbError } from '../../common/db-error.util';

@Injectable()
export class PayrollComponentService {
  constructor(
    @InjectRepository(PayrollComponent)
    private readonly repository: Repository<PayrollComponent>,
  ) {}

  findAll(): Promise<PayrollComponent[]> {
    return this.repository.find({ order: { name: 'ASC' } });
  }

  findOne(id: string): Promise<PayrollComponent | null> {
    return this.repository.findOne({ where: { id } });
  }

  findByCode(code: string): Promise<PayrollComponent | null> {
    return this.repository.findOne({ where: { code } });
  }

  async create(dto: CreatePayrollComponentDto): Promise<PayrollComponent> {
    const entity = this.repository.create({
      code: dto.code,
      name: dto.name,
      componentType: dto.componentType,
      isStatutory: dto.isStatutory ?? false,
      isActive: true,
      description: dto.description ?? null,
      createdBy: dto.createdBy,
    });
    try {
      return await this.repository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdatePayrollComponentDto): Promise<PayrollComponent> {
    const existing = await this.findOne(id);
    if (!existing) throw new NotFoundException(`PayrollComponent ${id} not found`);
    try {
      await this.repository.update({ id }, dto);
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }
}
