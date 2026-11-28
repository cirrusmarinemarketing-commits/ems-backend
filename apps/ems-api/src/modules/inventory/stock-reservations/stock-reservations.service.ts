import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StockReservation } from './entities/stock-reservation.entity';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: read-only -- see entities/stock-reservation.entity.ts
// for why there is no create/release/consume here any more.
//
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: "reading reservations... Call it before any
// operation whose result depends on it."
@Injectable()
export class StockReservationsService {
  constructor(
    @InjectRepository(StockReservation)
    private readonly repository: Repository<StockReservation>,
    private readonly requestExpiryService: RequestExpiryService,
  ) {}

  async findAll(partId?: string, status?: string): Promise<StockReservation[]> {
    await this.requestExpiryService.expireStaleRequests();
    const where: Record<string, unknown> = {};
    if (partId) where.partId = partId;
    if (status) where.status = status;
    return this.repository.find({ where, order: { createdAt: 'DESC' } });
  }
}
