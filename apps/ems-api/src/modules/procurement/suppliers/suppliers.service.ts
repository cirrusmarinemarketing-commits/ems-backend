import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Supplier } from './entities/supplier.entity';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { rethrowDbError } from '../../../common/db-error.util';

@Injectable()
export class SupplierService {
  constructor(
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
  ) {}

  // [Merge step 6 -- batch 2] search/status params added -- lifted from
  // inventory_sys's own findAll(search?, status?), which
  // inventory_sys/frontend's AddLot.tsx/AddLotModal.tsx depend on for
  // their supplier-picker search box (confirmed live). Ordering switched
  // from createdAt DESC to name ASC to match -- this route had zero real
  // external callers before this task (confirmed live), so there was no
  // existing dependency on the old order to preserve.
  findAll(search?: string, status?: string): Promise<Supplier[]> {
    return this.supplierRepository.find({
      where: {
        ...(search ? { name: ILike(`%${search}%`) } : {}),
        ...(status ? { status: status as Supplier['status'] } : {}),
      },
      order: { name: 'ASC' },
    });
  }

  findOne(id: string): Promise<Supplier | null> {
    return this.supplierRepository.findOne({ where: { id } });
  }

  async create(dto: CreateSupplierDto): Promise<Supplier> {
    try {
      const entity = this.supplierRepository.create({
        ...dto,
        rating: dto.rating?.toString(),
      });
      return await this.supplierRepository.save(entity);
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateSupplierDto): Promise<Supplier | null> {
    try {
      await this.supplierRepository.update(
        { id },
        {
          ...dto,
          rating: dto.rating?.toString(),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // DB protects this: procurement.quote_requests.awarded_supplier_id and
  // purchase_orders.supplier_id are ON DELETE SET NULL, so deleting a
  // supplier never orphans a foreign key -- it just clears the reference.
  async remove(id: string): Promise<void> {
    try {
      await this.supplierRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
