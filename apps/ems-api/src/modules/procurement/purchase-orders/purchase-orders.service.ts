import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PurchaseOrder } from './entities/purchase-order.entity';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { UpdatePurchaseOrderDto } from './dto/update-purchase-order.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class PurchaseOrderService {
  constructor(
    @InjectRepository(PurchaseOrder)
    private readonly purchaseOrderRepository: Repository<PurchaseOrder>,
  ) {}

  findAll(): Promise<PurchaseOrder[]> {
    return this.purchaseOrderRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<PurchaseOrder | null> {
    return this.purchaseOrderRepository.findOne({ where: { id } });
  }

  async create(dto: CreatePurchaseOrderDto): Promise<PurchaseOrder> {
    try {
      const entity = this.purchaseOrderRepository.create({
        ...dto,
        taxRate: dto.taxRate?.toString(),
      });
      return await this.purchaseOrderRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdatePurchaseOrderDto): Promise<PurchaseOrder | null> {
    try {
      await this.purchaseOrderRepository.update(
        { id },
        {
          ...dto,
          taxRate: dto.taxRate?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.purchaseOrderRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
