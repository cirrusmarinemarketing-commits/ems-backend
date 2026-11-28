import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PurchaseOrderLine } from './entities/purchase-order-line.entity';
import { CreatePurchaseOrderLineDto } from './dto/create-purchase-order-line.dto';
import { UpdatePurchaseOrderLineDto } from './dto/update-purchase-order-line.dto';
import { ReceivePurchaseOrderLineDto } from './dto/receive-purchase-order-line.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class PurchaseOrderLineService {
  constructor(
    @InjectRepository(PurchaseOrderLine)
    private readonly lineRepository: Repository<PurchaseOrderLine>,
  ) {}

  findAll(): Promise<PurchaseOrderLine[]> {
    return this.lineRepository.find();
  }

  findOne(id: string): Promise<PurchaseOrderLine | null> {
    return this.lineRepository.findOne({ where: { id } });
  }

  private async getOrThrow(id: string): Promise<PurchaseOrderLine> {
    const record = await this.findOne(id);
    if (!record) throw new NotFoundException(`PurchaseOrderLine ${id} not found`);
    return record;
  }

  async create(dto: CreatePurchaseOrderLineDto): Promise<PurchaseOrderLine> {
    try {
      const entity = this.lineRepository.create({
        ...dto,
        quantity: dto.quantity.toString(),
        unitPrice: dto.unitPrice.toString(),
      });
      return await this.lineRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdatePurchaseOrderLineDto): Promise<PurchaseOrderLine> {
    await this.getOrThrow(id);
    try {
      await this.lineRepository.update(
        { id },
        {
          ...dto,
          quantity: dto.quantity?.toString(),
          unitPrice: dto.unitPrice?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.getOrThrow(id);
  }

  // Retired: receiving is now document-based (inventory.purchase_receipts).
  // quantity_received for a stock line (item_id set) can only be raised by
  // completing a purchase receipt that names this line via po_line_id --
  // the DB itself now rejects a direct UPDATE from here
  // (procurement.guard_po_line_receiving, unless called from inside that
  // one trigger's own transaction). Kept as an explicit, clearly-worded
  // rejection rather than removing the route outright -- the smaller
  // change of the two options, and a caller hitting this stale endpoint
  // gets pointed at the real flow instead of a bare 404.
  async receive(_id: string, _dto: ReceivePurchaseOrderLineDto): Promise<never> {
    throw new BadRequestException(
      'quantity_received can no longer be set directly. It is raised automatically when a purchase receipt ' +
        '(inventory.purchase_receipts) naming this line via po_line_id is completed -- see ' +
        'POST /inventory/purchase-receipts and POST /inventory/purchase-receipts/from-po/:poId.',
    );
  }

  // procurement.guard_po_line_receiving (BEFORE DELETE) rejects deleting a
  // line that has already received any stock -- surfaced here as a 400.
  async remove(id: string): Promise<void> {
    await this.getOrThrow(id);
    try {
      await this.lineRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
