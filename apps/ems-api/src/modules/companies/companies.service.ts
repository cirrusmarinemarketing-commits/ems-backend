import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from './entities/company.entity';
import { CompanyBankAccount } from './entities/company-bank-account.entity';

export type CompanyWithBankAccounts = Company & { bankAccounts: CompanyBankAccount[] };

@Injectable()
export class CompaniesService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepository: Repository<Company>,
    @InjectRepository(CompanyBankAccount)
    private readonly bankAccountRepository: Repository<CompanyBankAccount>,
  ) {}

  // [Companies -> core migration, claude_prompt.txt] "add read-only
  // endpoints GET /companies (list)" -- same activeOnly-filter convention
  // already used by GET /departments, for consistency.
  findAll(activeOnly = false): Promise<Company[]> {
    return this.companyRepository.find({
      where: activeOnly ? { isActive: true } : {},
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<CompanyWithBankAccounts | null> {
    const company = await this.companyRepository.findOne({ where: { id } });
    if (!company) return null;
    const bankAccounts = await this.bankAccountRepository.find({
      where: { companyId: id },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
    return { ...company, bankAccounts };
  }
}
