import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ToolCheckout } from './entities/tool-checkout.entity';
import { attachUserNames } from '../../../../common/attach-user-name.util';

@Injectable()
export class ToolCheckoutService {
  constructor(
    @InjectRepository(ToolCheckout)
    private readonly toolCheckoutRepository: Repository<ToolCheckout>,
  ) {}

  private attachNames(rows: ToolCheckout[]): Promise<ToolCheckout[]> {
    return attachUserNames(
      this.toolCheckoutRepository.manager,
      rows,
      (r) => r.borrowerId,
      (r, name) => (r.borrowerName = name),
      (r, nickname) => (r.borrowerNickname = nickname),
    );
  }

  async findAll(): Promise<ToolCheckout[]> {
    const rows = await this.toolCheckoutRepository.find({ order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }

  async findOne(id: string): Promise<ToolCheckout | null> {
    const row = await this.toolCheckoutRepository.findOne({ where: { id } });
    if (!row) return null;
    const [withName] = await this.attachNames([row]);
    return withName;
  }

  // [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
  // Finding 3] Self-scoping for non-elevated (Staff/Technician) callers.
  async findAllForBorrower(borrowerId: string): Promise<ToolCheckout[]> {
    const rows = await this.toolCheckoutRepository.find({ where: { borrowerId }, order: { createdAt: 'DESC' } });
    return this.attachNames(rows);
  }
}
