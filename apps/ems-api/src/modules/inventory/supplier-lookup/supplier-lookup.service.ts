import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { SupplierLookupQueryDto } from './dto/supplier-lookup-query.dto';

export type SupplierLookupRow = { id: string; name: string; abbreviation: string | null };

// claude_prompt.txt ("Round 10: Lots and suppliers"), Task 3: "Supplier
// lookup for the picker... from procurement.suppliers. Do not change the
// procurement module or its data." Read-only raw SQL against that
// table -- nothing in the procurement module itself is imported or
// touched, the same way dashboard.service.ts already reads core.users
// directly without importing anything from user-access.
@Injectable()
export class SupplierLookupService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findAll(query: SupplierLookupQueryDto): Promise<{
    data: SupplierLookupRow[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search;

    const whereClause = search
      ? `WHERE status = 'active' AND (name ILIKE $1 OR abbreviation ILIKE $1)`
      : `WHERE status = 'active'`;
    const searchParam = search ? [`%${search}%`] : [];

    const countRows: { count: string }[] = await this.dataSource.query(
      `SELECT COUNT(*)::text AS count FROM procurement.suppliers ${whereClause}`,
      searchParam,
    );
    const total = Number(countRows[0].count);

    const limitParamIndex = searchParam.length + 1;
    const offsetParamIndex = searchParam.length + 2;
    const data: SupplierLookupRow[] = await this.dataSource.query(
      `
      SELECT id, name, abbreviation
      FROM procurement.suppliers
      ${whereClause}
      ORDER BY name
      LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
      `,
      [...searchParam, limit, (page - 1) * limit],
    );

    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }
}
