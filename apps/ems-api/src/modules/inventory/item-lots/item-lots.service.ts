import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Lot } from './entities/lot.entity';
import { LotLine } from './entities/lot-line.entity';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { CreateLotDto } from './dto/create-lot.dto';
import { UpdateLotDto } from './dto/update-lot.dto';
import { LotsQueryDto } from './dto/lots-query.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { attachUserNames } from '../../../common/attach-user-name.util';

export type LotLineView = {
  id: string;
  partId: string;
  stockCode: string;
  description: string;
  brandName: string | null;
  unitName: string | null;
  quantity: string;
  costPerUnit: string;
  sellingPriceSnapshot: string;
  remainingQuantity: string;
};

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten against the Round 1 lots/lot_lines tables
// -- no approval step, no update endpoint. The spec describes receiving
// as a one-shot action (create only); the stock ledger it immediately
// posts to is itself insert-only, so letting a lot be edited afterward
// would let its already-posted ledger rows drift from what the lot
// record claims. Not something the previous item-lots module had to
// consider (receiving wasn't insert-only before Round 1) -- a real
// decision, stated here, not silently carried over.
//
// claude_prompt.txt ("Round 10: Lots and suppliers"): "A lot's header can
// be edited after creation only for the supplier and the note... Nothing
// else about a lot or its lines can be edited, ever." update() below is
// the one exception to the create-only decision above -- narrower than a
// full edit, not a reversal of it: lot_lines and every other lot column
// stay exactly as immutable as they already were.
@Injectable()
export class ItemLotsService {
  constructor(
    @InjectRepository(Lot)
    private readonly lotsRepository: Repository<Lot>,
    @InjectRepository(LotLine)
    private readonly lotLinesRepository: Repository<LotLine>,
    @InjectRepository(InventoryItem)
    private readonly itemsRepository: Repository<InventoryItem>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  private async fetchHeaderRows(where: string, params: unknown[], limitOffsetSql = ''): Promise<Lot[]> {
    return this.dataSource.query(
      `
      SELECT
        l.id, l.lot_no AS "lotNo", l.po_number AS "poNumber",
        l.supplier_id AS "supplierId", s.name AS "supplierName",
        l.received_by AS "receivedBy",
        l.received_at AS "receivedAt", l.note, l.image_path AS "imagePath",
        l.updated_by AS "updatedBy", l.updated_at AS "updatedAt",
        l.created_at AS "createdAt"
      FROM inventory.lots l
      LEFT JOIN procurement.suppliers s ON s.id = l.supplier_id
      ${where}
      ORDER BY l.received_at DESC
      ${limitOffsetSql}
      `,
      params,
    );
  }

  private async attachNames(lots: Lot[]): Promise<Lot[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(
      manager, lots, (l) => l.receivedBy,
      (l, name) => (l.receiverName = name),
      (l, nickname) => (l.receiverNickname = nickname),
    );
    await attachUserNames(
      manager, lots, (l) => l.updatedBy,
      (l, name) => (l.editorName = name),
      (l, nickname) => (l.editorNickname = nickname),
    );
    return lots;
  }

  // claude_prompt.txt ("Round 10"), Task 3: "List lots: paginated, newest
  // first, searchable by lot number, PO number, and supplier name.
  // Returns the supplier name and the receiver's name." `partId` is the
  // pre-existing filter (Round 2), kept working -- see lots-query.dto.ts.
  // Backward compatible the same way items.service.ts's own findAll()
  // already is: omitting `page` (Stock.tsx's own ledger lot-name lookup,
  // the one existing caller) returns the exact old plain array.
  async findAll(
    query?: LotsQueryDto,
  ): Promise<Lot[] | { data: Lot[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    if (!query || query.page === undefined) {
      if (query?.partId) {
        const lotIds = await this.lotLinesRepository
          .createQueryBuilder('ll')
          .select('DISTINCT ll.lotId', 'lotId')
          .where('ll.partId = :partId', { partId: query.partId })
          .getRawMany<{ lotId: string }>();
        if (lotIds.length === 0) return [];
        const placeholders = lotIds.map((_, i) => `$${i + 1}`).join(', ');
        const rows = await this.fetchHeaderRows(`WHERE l.id IN (${placeholders})`, lotIds.map((r) => r.lotId));
        return this.attachNames(rows);
      }
      const rows = await this.fetchHeaderRows('', []);
      return this.attachNames(rows);
    }

    const page = query.page;
    const limit = query.limit ?? 20;
    const search = query.search;

    const whereClause = search
      ? 'WHERE (l.lot_no ILIKE $1 OR l.po_number ILIKE $1 OR s.name ILIKE $1)'
      : '';
    const searchParam = search ? [`%${search}%`] : [];

    const countRows: { count: string }[] = await this.dataSource.query(
      `
      SELECT COUNT(*)::text AS count
      FROM inventory.lots l
      LEFT JOIN procurement.suppliers s ON s.id = l.supplier_id
      ${whereClause}
      `,
      searchParam,
    );
    const total = Number(countRows[0].count);

    const limitParamIndex = searchParam.length + 1;
    const offsetParamIndex = searchParam.length + 2;
    const rows = await this.fetchHeaderRows(
      whereClause,
      [...searchParam, limit, (page - 1) * limit],
      `LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}`,
    );
    await this.attachNames(rows);

    return {
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  // claude_prompt.txt ("Round 10"), Task 3: "Get one lot: header (lot
  // number, PO number, supplier name, receiver name and time, note, last
  // edited by name and time if any) and its lines: part details from the
  // part master (stock code, description, brand, unit), quantity
  // received, cost per unit, selling price at receiving, and the
  // quantity still remaining in this lot for that part (use the existing
  // per-lot balance view)." part_lot_balances is that existing view (no
  // new one added).
  async findOne(id: string): Promise<Lot & { lines: LotLineView[] }> {
    const rows = await this.fetchHeaderRows('WHERE l.id = $1', [id]);
    if (rows.length === 0) throw new NotFoundException(`Lot ${id} not found`);
    const [lot] = rows;
    await this.attachNames([lot]);

    const lines: LotLineView[] = await this.dataSource.query(
      `
      SELECT
        ll.id, ll.part_id AS "partId",
        i.stock_code AS "stockCode", i.description,
        b.name AS "brandName", u.name AS "unitName",
        ll.quantity::text AS quantity,
        ll.cost_per_unit AS "costPerUnit",
        ll.selling_price_snapshot AS "sellingPriceSnapshot",
        COALESCE(plb.balance, 0)::text AS "remainingQuantity"
      FROM inventory.lot_lines ll
      JOIN inventory.items i ON i.id = ll.part_id
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      LEFT JOIN inventory.units u ON u.id = i.unit_id
      LEFT JOIN inventory.part_lot_balances plb ON plb.lot_id = ll.lot_id AND plb.part_id = ll.part_id
      WHERE ll.lot_id = $1
      ORDER BY ll.created_at ASC
      `,
      [id],
    );

    return { ...lot, lines };
  }

  // claude_prompt.txt (Round 1): "Receiving needs no approval, but the
  // person who did it must be recorded." receivedBy is resolved by the
  // controller from the authenticated caller, passed in here -- never
  // trusted from the request body.
  //
  // claude_prompt.txt ("Round 10"): lotNo is no longer set here -- the
  // database generates it (DEFAULT on the column, see
  // 1788540000000-InventoryLotsAndSuppliers); poNumber/supplierId take
  // the old free-text supplier's place. The header response is re-fetched
  // through the same enriched query findOne()/findAll() use (same
  // existing lesson this file already notes below for lines: TypeORM's
  // own save() doesn't know about a plain SQL column DEFAULT, so it
  // can't echo back the generated lot_no on its own).
  async create(dto: CreateLotDto, receivedBy: string): Promise<Lot & { lines: LotLine[] }> {
    try {
      const { lotId, lines } = await this.dataSource.transaction(async (manager) => {
        const itemsRepo = manager.getRepository(InventoryItem);
        const lotsRepo = manager.getRepository(Lot);
        const lotLinesRepo = manager.getRepository(LotLine);

        const savedLot = await lotsRepo.save(
          lotsRepo.create({
            poNumber: dto.poNumber,
            supplierId: dto.supplierId ?? null,
            receivedBy,
            note: dto.note ?? null,
            imagePath: dto.imagePath ?? null,
          }),
        );

        const lines: LotLine[] = [];
        for (const lineDto of dto.lines) {
          const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
          if (!part) throw new NotFoundException(`Part ${lineDto.partId} not found`);

          // claude_prompt.txt (Round 1): default is the master price;
          // given-and-different means the caller chose to change it,
          // which updates the master (the price-change-log trigger fires
          // automatically) and becomes this line's own snapshot.
          let sellingPrice = Number(part.unitPrice);
          if (lineDto.sellingPrice !== undefined && lineDto.sellingPrice !== sellingPrice) {
            await itemsRepo.update({ id: part.id }, { unitPrice: lineDto.sellingPrice.toString(), updatedBy: receivedBy });
            sellingPrice = lineDto.sellingPrice;
          }

          const saved = await lotLinesRepo.save(
            lotLinesRepo.create({
              lotId: savedLot.id,
              partId: lineDto.partId,
              quantity: lineDto.quantity.toString(),
              costPerUnit: lineDto.costPerUnit.toString(),
              sellingPriceSnapshot: sellingPrice.toString(),
            }),
          );
          // Re-fetch rather than returning `saved` as-is: TypeORM echoes
          // back the exact strings this code passed in (e.g. "175"), not
          // the database's own numeric(14,2)-formatted value ("175.00")
          // -- found by actually testing this against a scratch database,
          // not assumed. Every other read in this module already goes
          // through the database, so the immediate create() response
          // should format the same way, not differently.
          lines.push((await lotLinesRepo.findOne({ where: { id: saved.id } }))!);
        }

        return { lotId: savedLot.id, lines };
      });

      const headerRows = await this.fetchHeaderRows('WHERE l.id = $1', [lotId]);
      await this.attachNames(headerRows);
      return { ...headerRows[0], lines };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("Round 10"), Task 3: "Edit a lot header: a new
  // route that accepts only supplier_id and note, records the editor and
  // the time, and rejects any other field." UpdateLotDto itself (plus
  // the app's global whitelist/forbidNonWhitelisted ValidationPipe) is
  // what rejects any other field -- nothing here re-checks that.
  async update(id: string, dto: UpdateLotDto, editedBy: string): Promise<Lot & { lines: LotLineView[] }> {
    const existing = await this.lotsRepository.findOne({ where: { id } });
    if (!existing) throw new NotFoundException(`Lot ${id} not found`);

    try {
      await this.lotsRepository.update(
        { id },
        {
          ...(dto.supplierId !== undefined ? { supplierId: dto.supplierId } : {}),
          ...(dto.note !== undefined ? { note: dto.note } : {}),
          updatedBy: editedBy,
          updatedAt: new Date(),
        },
      );
    } catch (error) {
      rethrowDbError(error);
    }

    return this.findOne(id);
  }
}
