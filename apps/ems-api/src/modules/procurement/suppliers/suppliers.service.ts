import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, ILike, In, Repository } from 'typeorm';
import { Supplier } from './entities/supplier.entity';
import { SupplierBankAccount } from './entities/supplier-bank-account.entity';
import { SupplierBrand } from './entities/supplier-brand.entity';
import { Brand } from '../../inventory/brands/entities/brand.entity';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { SupplierBankAccountPayloadDto } from './dto/supplier-bank-account-payload.dto';
import { rethrowDbError } from '../../../common/db-error.util';

export type SupplierWithDetails = Supplier & {
  bankAccounts: SupplierBankAccount[];
  brandIds: string[];
};

@Injectable()
export class SupplierService {
  constructor(
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  // [Implement Supplier Create and Update APIs] "Validate all referenced
  // brand IDs before applying changes" -- checked against whichever
  // EntityManager the caller is already inside a transaction with, so this
  // reads the same not-yet-committed data the write itself will use (same
  // idiom as quotations.service.ts's validateVesselProjectPair).
  private async assertBrandIdsExist(manager: EntityManager, brandIds: string[]): Promise<void> {
    if (brandIds.length === 0) return;
    const found = await manager.getRepository(Brand).find({ where: { id: In(brandIds) } });
    const foundIds = new Set(found.map((b) => b.id));
    const missing = brandIds.filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw new BadRequestException({ error: `Invalid brandIds (no such brand): ${missing.join(', ')}` });
    }
  }

  // [Complete Supplier CRUD API Responses] Batches bank accounts/brand
  // links for MANY suppliers in two queries total (not N+1 per supplier)
  // via `supplierId IN (...)`, then groups them back in memory -- used by
  // findAll() below. Every id in `supplierIds` gets an entry in the
  // returned map, defaulting to empty arrays, so "no related records"
  // never needs special-casing by the caller.
  private async loadDetailsForMany(
    manager: EntityManager,
    supplierIds: string[],
  ): Promise<Map<string, { bankAccounts: SupplierBankAccount[]; brandIds: string[] }>> {
    const result = new Map<string, { bankAccounts: SupplierBankAccount[]; brandIds: string[] }>();
    for (const id of supplierIds) result.set(id, { bankAccounts: [], brandIds: [] });
    if (supplierIds.length === 0) return result;

    const [bankAccounts, brandLinks] = await Promise.all([
      manager.getRepository(SupplierBankAccount).find({ where: { supplierId: In(supplierIds) }, order: { createdAt: 'ASC' } }),
      manager.getRepository(SupplierBrand).find({ where: { supplierId: In(supplierIds) } }),
    ]);

    for (const account of bankAccounts) result.get(account.supplierId)!.bankAccounts.push(account);
    for (const link of brandLinks) result.get(link.supplierId)!.brandIds.push(link.brandId);
    return result;
  }

  private async loadDetails(manager: EntityManager, supplierId: string): Promise<{ bankAccounts: SupplierBankAccount[]; brandIds: string[] }> {
    const detailsBySupplierId = await this.loadDetailsForMany(manager, [supplierId]);
    return detailsBySupplierId.get(supplierId)!;
  }

  // [Merge step 6 -- batch 2] search/status params added -- lifted from
  // inventory_sys's own findAll(search?, status?), which
  // inventory_sys/frontend's AddLot.tsx/AddLotModal.tsx depend on for
  // their supplier-picker search box (confirmed live). Ordering switched
  // from createdAt DESC to name ASC to match -- this route had zero real
  // external callers before this task (confirmed live), so there was no
  // existing dependency on the old order to preserve.
  //
  // [Complete Supplier CRUD API Responses] Now returns bankAccounts/
  // brandIds for every supplier, same shape as create()/update() -- search/
  // status filtering, ordering, and permissions (enforced in the
  // controller, unchanged) are all applied exactly as before; only the
  // response shape per row grew two fields.
  async findAll(search?: string, status?: string): Promise<SupplierWithDetails[]> {
    const suppliers = await this.supplierRepository.find({
      where: {
        ...(search ? { name: ILike(`%${search}%`) } : {}),
        ...(status ? { status: status as Supplier['status'] } : {}),
      },
      order: { name: 'ASC' },
    });
    const detailsBySupplierId = await this.loadDetailsForMany(
      this.dataSource.manager,
      suppliers.map((s) => s.id),
    );
    return suppliers.map((s) => ({ ...s, ...detailsBySupplierId.get(s.id)! }));
  }

  // [Complete Supplier CRUD API Responses] Same shape as findAll()'s rows
  // and as create()/update()'s own return value. Returns null (unchanged)
  // when the supplier itself does not exist -- the controller's existing
  // `if (!record) throw new NotFoundException(...)` keeps working exactly
  // as before without any change to the controller itself.
  async findOne(id: string): Promise<SupplierWithDetails | null> {
    const supplier = await this.supplierRepository.findOne({ where: { id } });
    if (!supplier) return null;
    const details = await this.loadDetails(this.dataSource.manager, id);
    return { ...supplier, ...details };
  }

  // [Implement Supplier Create and Update APIs] Creates the supplier and
  // every submitted bank account/brand link inside a single transaction --
  // any failure (including an invalid brandId, or a DB-level constraint
  // violation on a bank account) rolls back the whole thing, so a supplier
  // is never left behind with only some of its submitted related records.
  // Returns bankAccounts/brandIds alongside the supplier fields because
  // create() is the only place generated bank-account ids ever reach the
  // caller -- update()'s per-item edit-by-id diffing has no other way to
  // learn them.
  async create(dto: CreateSupplierDto): Promise<SupplierWithDetails> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const manager = queryRunner.manager;
      const brandIds = dto.brandIds ?? [];
      await this.assertBrandIdsExist(manager, brandIds);

      const { bankAccounts: _bankAccounts, brandIds: _brandIds, ...supplierFields } = dto;
      const supplier = await manager.getRepository(Supplier).save(
        manager.getRepository(Supplier).create({
          ...supplierFields,
          rating: dto.rating?.toString(),
        }),
      );

      const bankAccounts: SupplierBankAccount[] = [];
      for (const account of dto.bankAccounts ?? []) {
        const saved = await manager.getRepository(SupplierBankAccount).save(
          manager.getRepository(SupplierBankAccount).create({
            supplierId: supplier.id,
            bankName: account.bankName ?? null,
            bankAccountName: account.bankAccountName,
            bankAccountNumber: account.bankAccountNumber,
          }),
        );
        bankAccounts.push(saved);
      }

      for (const brandId of brandIds) {
        await manager.getRepository(SupplierBrand).save(
          manager.getRepository(SupplierBrand).create({ supplierId: supplier.id, brandId }),
        );
      }

      await queryRunner.commitTransaction();
      return { ...supplier, bankAccounts, brandIds };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      rethrowDbError(err);
    } finally {
      await queryRunner.release();
    }
  }

  // [Implement Supplier Create and Update APIs] Updates supplier fields and,
  // for bankAccounts/brandIds specifically, applies "complete desired
  // collection" replace semantics ONLY when the field is present in the
  // request body at all -- an omitted field leaves the existing collection
  // completely untouched (dto.bankAccounts === undefined / dto.brandIds ===
  // undefined are the only two checks that matter here; an explicit empty
  // array `[]` is a valid "remove everything" request, not "omitted").
  // Locks the supplier row for the duration of the transaction so a
  // concurrent update to the same supplier's related collections cannot
  // interleave with this one.
  async update(id: string, dto: UpdateSupplierDto): Promise<SupplierWithDetails | null> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const manager = queryRunner.manager;
      const existing = await manager.findOne(Supplier, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!existing) {
        await queryRunner.rollbackTransaction();
        return null;
      }

      if (dto.brandIds !== undefined) {
        await this.assertBrandIdsExist(manager, dto.brandIds);
      }

      if (dto.bankAccounts !== undefined) {
        await this.assertBankAccountIdsBelongToSupplier(manager, id, dto.bankAccounts);
      }

      const { bankAccounts, brandIds, ...supplierFields } = dto;
      await manager.getRepository(Supplier).update(
        { id },
        {
          ...supplierFields,
          rating: dto.rating?.toString(),
        },
      );

      if (bankAccounts !== undefined) {
        await this.replaceBankAccounts(manager, id, bankAccounts);
      }

      if (brandIds !== undefined) {
        await this.replaceBrandLinks(manager, id, brandIds);
      }

      await queryRunner.commitTransaction();
    } catch (err) {
      await queryRunner.rollbackTransaction();
      rethrowDbError(err);
    } finally {
      await queryRunner.release();
    }

    const supplier = await this.supplierRepository.findOne({ where: { id } });
    if (!supplier) return null;
    const details = await this.loadDetails(this.dataSource.manager, id);
    return { ...supplier, ...details };
  }

  // Guards against a client submitting another supplier's bank-account id
  // (which would otherwise silently reassign that row via the update()
  // below -- TypeORM's `.update({id}, {...})` only matches on `id`, not
  // `id AND supplierId`).
  private async assertBankAccountIdsBelongToSupplier(
    manager: EntityManager,
    supplierId: string,
    submitted: SupplierBankAccountPayloadDto[],
  ): Promise<void> {
    const submittedIds = submitted.filter((a) => a.id).map((a) => a.id as string);
    if (submittedIds.length === 0) return;
    const existing = await manager.getRepository(SupplierBankAccount).find({ where: { id: In(submittedIds) } });
    const existingById = new Map(existing.map((a) => [a.id, a]));
    for (const wantedId of submittedIds) {
      const row = existingById.get(wantedId);
      if (!row || row.supplierId !== supplierId) {
        throw new BadRequestException({ error: `bankAccounts.id ${wantedId} does not belong to this supplier` });
      }
    }
  }

  private async replaceBankAccounts(
    manager: EntityManager,
    supplierId: string,
    submitted: SupplierBankAccountPayloadDto[],
  ): Promise<void> {
    const repo = manager.getRepository(SupplierBankAccount);
    const existing = await repo.find({ where: { supplierId } });
    const submittedIds = new Set(submitted.filter((a) => a.id).map((a) => a.id as string));

    const toRemove = existing.filter((a) => !submittedIds.has(a.id));
    if (toRemove.length > 0) {
      await repo.remove(toRemove);
    }

    for (const account of submitted) {
      if (account.id) {
        await repo.update(
          { id: account.id },
          {
            bankName: account.bankName ?? null,
            bankAccountName: account.bankAccountName,
            bankAccountNumber: account.bankAccountNumber,
          },
        );
      } else {
        await repo.save(
          repo.create({
            supplierId,
            bankName: account.bankName ?? null,
            bankAccountName: account.bankAccountName,
            bankAccountNumber: account.bankAccountNumber,
          }),
        );
      }
    }
  }

  private async replaceBrandLinks(manager: EntityManager, supplierId: string, brandIds: string[]): Promise<void> {
    const repo = manager.getRepository(SupplierBrand);
    const existing = await repo.find({ where: { supplierId } });
    const desired = new Set(brandIds);
    const existingByBrandId = new Map(existing.map((l) => [l.brandId, l]));

    const toRemove = existing.filter((l) => !desired.has(l.brandId));
    if (toRemove.length > 0) {
      await repo.remove(toRemove);
    }

    const toAdd = brandIds.filter((brandId) => !existingByBrandId.has(brandId));
    for (const brandId of toAdd) {
      await repo.save(repo.create({ supplierId, brandId }));
    }
  }

  // DB protects this: procurement.quote_requests.awarded_supplier_id and
  // purchase_orders.supplier_id are ON DELETE SET NULL, so deleting a
  // supplier never orphans a foreign key -- it just clears the reference.
  // supplier_bank_accounts/supplier_brands are both ON DELETE CASCADE
  // (migration 1796199000000), so this also removes every related row --
  // unchanged from existing behavior, just now with two more cascades.
  async remove(id: string): Promise<void> {
    try {
      await this.supplierRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
