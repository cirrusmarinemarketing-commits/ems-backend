import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExpenseClaim } from './entities/expense-claim.entity';
import { attachUserNames } from '../../common/attach-user-name.util';

@Injectable()
export class ExpenseClaimService {
  constructor(
    @InjectRepository(ExpenseClaim)
    private readonly expenseClaimRepository: Repository<ExpenseClaim>,
  ) {}

  private attachNames(rows: ExpenseClaim[]): Promise<ExpenseClaim[]> {
    return attachUserNames(
      this.expenseClaimRepository.manager,
      rows,
      (r) => r.submitterId,
      (r, name) => (r.submitterName = name),
      (r, nickname) => (r.submitterNickname = nickname),
    );
  }

  async findAll(): Promise<ExpenseClaim[]> {
    const rows = await this.expenseClaimRepository.find({ order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }

  // [Comprehensive Backend Authorization Audit, claude_prompt.txt v224 --
  // Finding 4] Same self-scoping pattern as other domains this round.
  async findAllForSubmitter(submitterId: string): Promise<ExpenseClaim[]> {
    const rows = await this.expenseClaimRepository.find({ where: { submitterId }, order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }

  async findOne(id: string): Promise<ExpenseClaim | null> {
    const row = await this.expenseClaimRepository.findOne({ where: { id } });
    if (!row) return null;
    const [withName] = await this.attachNames([row]);
    return withName;
  }
}
