import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { InventoryItem } from './entities/inventory-item.entity';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import { ItemsQueryDto } from './dto/items-query.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 3: rewritten for the Round 1 "part" master shape
// (1788535000000-InventoryRedesignPartMaster). No more stock_balances/
// warehouses/item_units/item_lots/item_equivalent_groups joins -- none of
// those tables exist any more (dropped in Round 1), so this is back to a
// plain one-row-per-item read model, same as the simplest form this file
// had before the warehouse/stock-overview joins were ever added.
//
// `unit` (a resolved, human-readable label) is kept alongside the raw
// `unitId`, same as before -- unit_id is restored (Round 2 Step 0) and
// still resolves exactly the same way.
//
// barcodeMissingReasons is removed: stock_code is now always computed and
// NOT NULL (inventory.items_set_stock_code() raises rather than leaving it
// null), so there is nothing that can be "missing" any more.
//
// getStockOverview() is removed entirely -- it was built on
// stock_balances/item_units/item_lots(old)/item_equivalent_groups, all
// gone or replaced in Round 1. There is no renamed equivalent; balance
// reading moves to the new stock-ledger module (Step 4, scoped there as a
// read-only API over the Round 1 views).
export type InventoryItemView = {
  id: string;
  description: string;
  partCode: string;
  stockCode: string;
  unitPrice: string;
  returnPolicy: string;
  imagePath: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string | null;
  companyId: string;
  companyName: string | null;
  categoryId: string;
  categoryName: string | null;
  unitId: string;
  unit: string;
  unitName: string | null;
  unitAbbreviation: string | null;
  brandId: string;
  brandName: string | null;
  isActive: boolean;
  reorderPoint: string;
};

type RawRow = {
  id: string;
  description: string;
  part_code: string;
  stock_code: string;
  unit_price: string;
  return_policy: string;
  image_path: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string | null;
  company_id: string;
  company_name: string | null;
  category_id: string;
  category_name: string | null;
  unit_id: string;
  unit_name: string | null;
  unit_abbreviation: string | null;
  brand_id: string;
  brand_name: string | null;
  is_active: boolean;
  reorder_point: string;
};

@Injectable()
export class InventoryItemService {
  constructor(
    @InjectRepository(InventoryItem)
    private readonly inventoryItemRepository: Repository<InventoryItem>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  // claude_prompt.txt ("v231 -- Inventory Item Activation and Reorder
  // Point Implementation"): deliberately unfiltered by is_active --
  // "Administrative item management must still allow users to view and
  // reactivate inactive items... Do not globally filter inactive items
  // from every query." This is the plain findAll()/findOne() path (the
  // Parts admin page, and historical-record resolution); see
  // fetchSearchRows() below for the one path that DOES exclude inactive
  // items (the shared new-transaction part picker).
  private async fetchRows(id?: string): Promise<RawRow[]> {
    const where = id ? 'WHERE i.id = $1' : '';
    const params = id ? [id] : [];
    return this.dataSource.query(
      `
      SELECT
        i.id, i.description, i.part_code, i.stock_code, i.unit_price,
        i.return_policy, i.image_path,
        i.created_at, i.updated_at, i.created_by, i.updated_by,
        i.company_id, comp.name AS company_name,
        i.category_id, cat.name AS category_name,
        i.unit_id, u.name AS unit_name, u.abbreviation AS unit_abbreviation,
        i.brand_id, b.name AS brand_name,
        i.is_active, i.reorder_point::text AS reorder_point
      FROM inventory.items i
      LEFT JOIN inventory.item_categories cat ON cat.id = i.category_id
      LEFT JOIN core.companies comp ON comp.id = i.company_id
      LEFT JOIN inventory.units u ON u.id = i.unit_id
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      ${where}
      ORDER BY i.created_at DESC
      `,
      params,
    );
  }

  // claude_prompt.txt ("Round 7"), Task 4: "The parts list may hold
  // thousands of rows, so do not load them into a dropdown... First check
  // whether the existing parts endpoint can search and paginate. If it
  // cannot, stop and tell me before changing the backend" -- it could
  // not (confirmed: findAll() took no query params at all); you then
  // authorized adding this. Search matches stock code, part code,
  // description, or brand name (the four fields Task 4 names), case-
  // insensitive, partial match.
  //
  // claude_prompt.txt ("v231 -- Inventory Item Activation and Reorder
  // Point Implementation"): this is the ONE path that excludes inactive
  // items -- confirmed, by reading usePartsSearch.ts's own comment
  // ("Shared by Receiving/Requisition/Sale's part pickers"), that this
  // exact paginated/searchable query is the shared backend for every
  // new-transaction item picker in the app. The plain, unfiltered
  // fetchRows() above (the admin Parts page, and historical-record
  // resolution) is deliberately untouched -- "do not globally filter
  // inactive items from every query."
  private async fetchSearchRows(search: string | undefined, page: number, limit: number): Promise<{ rows: RawRow[]; total: number }> {
    const conditions = ['i.is_active = true'];
    const searchParam: string[] = [];
    if (search) {
      searchParam.push(`%${search}%`);
      conditions.push('(i.description ILIKE $1 OR i.part_code ILIKE $1 OR i.stock_code ILIKE $1 OR b.name ILIKE $1)');
    }
    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const countRows: { count: string }[] = await this.dataSource.query(
      `
      SELECT COUNT(*)::text AS count
      FROM inventory.items i
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      ${whereClause}
      `,
      searchParam,
    );
    const total = Number(countRows[0].count);

    const limitParamIndex = searchParam.length + 1;
    const offsetParamIndex = searchParam.length + 2;
    const rows: RawRow[] = await this.dataSource.query(
      `
      SELECT
        i.id, i.description, i.part_code, i.stock_code, i.unit_price,
        i.return_policy, i.image_path,
        i.created_at, i.updated_at, i.created_by, i.updated_by,
        i.company_id, comp.name AS company_name,
        i.category_id, cat.name AS category_name,
        i.unit_id, u.name AS unit_name, u.abbreviation AS unit_abbreviation,
        i.brand_id, b.name AS brand_name,
        i.is_active, i.reorder_point::text AS reorder_point
      FROM inventory.items i
      LEFT JOIN inventory.item_categories cat ON cat.id = i.category_id
      LEFT JOIN core.companies comp ON comp.id = i.company_id
      LEFT JOIN inventory.units u ON u.id = i.unit_id
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      ${whereClause}
      ORDER BY i.created_at DESC
      LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
      `,
      [...searchParam, limit, (page - 1) * limit],
    );

    return { rows, total };
  }

  private mapRow(r: RawRow): InventoryItemView {
    return {
      id: r.id,
      description: r.description,
      partCode: r.part_code,
      stockCode: r.stock_code,
      unitPrice: r.unit_price,
      returnPolicy: r.return_policy,
      imagePath: r.image_path,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      createdBy: r.created_by,
      updatedBy: r.updated_by,
      companyId: r.company_id,
      companyName: r.company_name,
      categoryId: r.category_id,
      categoryName: r.category_name,
      unitId: r.unit_id,
      unit: r.unit_abbreviation ?? r.unit_name ?? '',
      unitName: r.unit_name,
      unitAbbreviation: r.unit_abbreviation,
      brandId: r.brand_id,
      brandName: r.brand_name,
      isActive: r.is_active,
      reorderPoint: r.reorder_point,
    };
  }

  async findAll(
    query?: ItemsQueryDto,
  ): Promise<InventoryItemView[] | { data: InventoryItemView[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    if (!query || query.page === undefined) {
      // Exactly the pre-Task-4 behavior: every existing caller (none of
      // which ever sends `page`) gets the identical plain array it always
      // got, `search` included -- only `?page=...` opts into the new
      // paginated shape below.
      return (await this.fetchRows()).map((r) => this.mapRow(r));
    }

    const page = query.page;
    const limit = query.limit ?? 20;
    const { rows, total } = await this.fetchSearchRows(query.search, page, limit);
    return {
      data: rows.map((r) => this.mapRow(r)),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findOne(id: string): Promise<InventoryItemView | null> {
    const rows = await this.fetchRows(id);
    if (rows.length === 0) return null;
    return this.mapRow(rows[0]);
  }

  async create(dto: CreateInventoryItemDto): Promise<InventoryItemView> {
    try {
      const item = this.inventoryItemRepository.create({
        description: dto.description,
        partCode: dto.partCode,
        brandId: dto.brandId,
        categoryId: dto.categoryId,
        unitId: dto.unitId,
        companyId: dto.companyId,
        unitPrice: dto.unitPrice.toString(),
        returnPolicy: dto.returnPolicy,
        imagePath: dto.imagePath ?? null,
        createdBy: dto.createdBy,
        // claude_prompt.txt ("v231 -- Inventory Item Activation and
        // Reorder Point Implementation"): explicit application-level
        // defaults (true / 5) when omitted, same as every other
        // optional-with-a-default field on this DTO (e.g. imagePath
        // above) -- not left to the DB column's own DEFAULT alone.
        isActive: dto.isActive ?? true,
        reorderPoint: (dto.reorderPoint ?? 5).toString(),
      });
      const saved = await this.inventoryItemRepository.save(item);
      return (await this.findOne(saved.id))!;
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async update(id: string, dto: UpdateInventoryItemDto): Promise<InventoryItemView | null> {
    try {
      await this.inventoryItemRepository.update(
        { id },
        {
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.partCode !== undefined ? { partCode: dto.partCode } : {}),
          ...(dto.brandId !== undefined ? { brandId: dto.brandId } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.unitId !== undefined ? { unitId: dto.unitId } : {}),
          ...(dto.companyId !== undefined ? { companyId: dto.companyId } : {}),
          ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice.toString() } : {}),
          ...(dto.returnPolicy !== undefined ? { returnPolicy: dto.returnPolicy } : {}),
          ...(dto.imagePath !== undefined ? { imagePath: dto.imagePath } : {}),
          // claude_prompt.txt ("v231 -- Inventory Item Activation and
          // Reorder Point Implementation"): isActive=false deactivates,
          // isActive=true reactivates -- this same conditional-spread
          // pattern already means omitting the field leaves the
          // existing value untouched, exactly as every other optional
          // field on this DTO already behaves. No physical row deletion
          // is ever involved here -- that remains remove()'s own,
          // separate, unrelated path.
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.reorderPoint !== undefined ? { reorderPoint: dto.reorderPoint.toString() } : {}),
          ...(dto.updatedBy !== undefined ? { updatedBy: dto.updatedBy } : {}),
        },
      );
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  // DB enforces the real protection here: item_id on job_parts/
  // quotation_lines/stock_ledger etc. is ON DELETE RESTRICT/SET NULL (or,
  // for stock_ledger, append-only with no cascade at all), so deleting an
  // item still referenced anywhere fails with a foreign-key violation
  // (translated to 409 by rethrowDbError), not silently orphaning history.
  async remove(id: string): Promise<void> {
    try {
      await this.inventoryItemRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }
}
