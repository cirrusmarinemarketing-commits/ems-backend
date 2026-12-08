import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { QuotationLine } from './entities/quotation-line.entity';
import { CreateQuotationLineDto } from './dto/create-quotation-line.dto';
import { UpdateQuotationLineDto } from './dto/update-quotation-line.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class QuotationLineService {
  constructor(
    @InjectRepository(QuotationLine)
    private readonly lineRepository: Repository<QuotationLine>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  findAll(): Promise<QuotationLine[]> {
    return this.lineRepository.find({ order: { sortOrder: 'ASC' } });
  }

  findOne(id: string): Promise<QuotationLine | null> {
    return this.lineRepository.findOne({ where: { id } });
  }

  // claude_prompt.txt ("Implement Quotation Status Immutability Fix"): the
  // parent quotation's status must be checked -- and locked, to close the
  // same race the header-level replace()/update() already guard against --
  // before the line is inserted. Accepted/Rejected/Expired are all
  // immutable, matching quotations.service.ts's own replace()/update()
  // error shape; Draft and Sent are unaffected.
  async create(dto: CreateQuotationLineDto): Promise<QuotationLine> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const parent: { status: string }[] = await manager.query(
          `SELECT status FROM sales.quotations WHERE id = $1 FOR UPDATE`,
          [dto.quotationId],
        );
        if (!parent[0]) {
          throw new NotFoundException({ error: 'Quotation not found' });
        }
        if (parent[0].status === 'accepted') {
          throw new ForbiddenException(
            'Quotation is accepted and cannot be modified',
            { errorCode: 'QUOTATION_ACCEPTED_IMMUTABLE' },
          );
        }
        if (parent[0].status === 'rejected' || parent[0].status === 'expired') {
          throw new ForbiddenException(
            'Quotation is not a Draft and cannot be modified directly; create a Revision instead',
            { errorCode: 'QUOTATION_NOT_DRAFT_IMMUTABLE' },
          );
        }
        const entity = manager.getRepository(QuotationLine).create({
          ...dto,
          quantity: dto.quantity.toString(),
          unitPrice: dto.unitPrice.toString(),
          unitCost: dto.unitCost?.toString(),
          unitCostForeign: dto.unitCostForeign?.toString(),
          exchangeRate: dto.exchangeRate?.toString(),
          markupPercent: dto.markupPercent?.toString(),
        });
        return await manager.getRepository(QuotationLine).save(entity);
      });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  // Implement -- Quotation Permissions & Accepted Immutability, Correction
  // 1 (v177): this check applies to update() ONLY. remove() below is
  // deliberately untouched -- the Delete Workflow (quotation and
  // quotation-line DELETE alike) is explicitly out of scope for this
  // task, and must not gain any new Accepted-status restriction here.
  //
  // claude_prompt.txt ("Implement Quotation Status Immutability Fix"):
  // widened from accepted-only to accepted/rejected/expired -- Sent must
  // remain editable here, unchanged.
  async update(id: string, dto: UpdateQuotationLineDto): Promise<QuotationLine | null> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const parent: { status: string }[] = await manager.query(
          `SELECT q.status FROM sales.quotations q
           JOIN sales.quotation_lines l ON l.quotation_id = q.id
           WHERE l.id = $1
           FOR UPDATE OF q`,
          [id],
        );
        if (!parent[0]) return;
        if (parent[0].status === 'accepted') {
          throw new ForbiddenException(
            'Quotation is accepted and cannot be modified',
            { errorCode: 'QUOTATION_ACCEPTED_IMMUTABLE' },
          );
        }
        if (parent[0].status === 'rejected' || parent[0].status === 'expired') {
          throw new ForbiddenException(
            'Quotation is not a Draft and cannot be modified directly; create a Revision instead',
            { errorCode: 'QUOTATION_NOT_DRAFT_IMMUTABLE' },
          );
        }
        await manager.getRepository(QuotationLine).update(
          { id },
          {
            ...dto,
            quantity: dto.quantity?.toString(),
            unitPrice: dto.unitPrice?.toString(),
            unitCost: dto.unitCost?.toString(),
            unitCostForeign: dto.unitCostForeign?.toString(),
            exchangeRate: dto.exchangeRate?.toString(),
            markupPercent: dto.markupPercent?.toString(),
          },
        );
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.lineRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
