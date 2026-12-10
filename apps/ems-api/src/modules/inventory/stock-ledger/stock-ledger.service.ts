import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StockLedger } from './entities/stock-ledger.entity';
import { StockLedgerQueryDto } from './dto/stock-ledger-query.dto';
import { attachUserNames } from '../../../common/attach-user-name.util';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten over the Round 1 inventory.stock_ledger
// (partId/movementType filters, same pagination shape as before).
@Injectable()
export class StockLedgerService {
  constructor(
    @InjectRepository(StockLedger)
    private readonly repository: Repository<StockLedger>,
  ) {}

  // claude_prompt.txt ("Round 8"), Task 1: "add the person's name to the
  // stock ledger responses as a read-only lookup, reusing the same
  // shared name-lookup utility the request endpoints already use. Keep
  // the raw id in the response too." attachUserNames() is that same
  // utility (common/attach-user-name.util.ts); nothing else about these
  // two endpoints changed.
  async findAll(query: StockLedgerQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Record<string, unknown> = {};
    if (query.partId) where.partId = query.partId;
    if (query.movementType) where.movementType = query.movementType;

    const [data, total] = await this.repository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    await attachUserNames(this.repository.manager, data, (r) => r.actor, (r, name) => (r.actorName = name), (r, nickname) => (r.actorNickname = nickname));

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string): Promise<StockLedger> {
    const ledger = await this.repository.findOne({ where: { id } });
    if (!ledger) throw new NotFoundException(`Stock ledger ${id} not found`);
    await attachUserNames(this.repository.manager, [ledger], (r) => r.actor, (r, name) => (r.actorName = name), (r, nickname) => (r.actorNickname = nickname));
    return ledger;
  }
}
