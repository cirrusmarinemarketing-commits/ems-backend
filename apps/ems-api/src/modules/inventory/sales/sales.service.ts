import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Sale, SaleStatus, SaleTotals } from './entities/sale.entity';
import { SaleLine } from './entities/sale-line.entity';
import { CreateSaleDto } from './dto/create-sale.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { attachUserNames } from '../../../common/attach-user-name.util';
import { loadPaymentSummaries } from './sale-payments.service';
import { daysBetweenBangkokDateKeys, toBangkokDateKey } from '../../../common/bangkok-time.util';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: same shape as RequisitionsService (Round 2).
// createSale() reserves stock immediately via the same FIFO trigger on
// sale_lines insert (inventory.sale_lines_reserve/fifo_reserve) --
// identical "insufficient stock" 400 behavior, same rethrowDbError
// handling, nothing re-implemented.
//
// claude_prompt.txt ("Round 4: Approval routes"): approveSale()/
// rejectSale() are now wired to real routes (see sales.controller.ts),
// protected only by JwtAuthGuard, no permission check of any kind --
// "Who is allowed to approve is not decided."
@Injectable()
export class SalesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly requestExpiryService: RequestExpiryService,
  ) {}

  async createSale(dto: CreateSaleDto, createdBy: string) {
    // claude_prompt.txt (Task 4): "before any operation whose result
    // depends on it: ... creating a request (before the availability
    // check)."
    await this.requestExpiryService.expireStaleRequests();
    const due = this.resolveDue(dto.dueAt, dto.creditDays);

    let saleId: string;
    try {
      saleId = await this.dataSource.transaction(async (manager) => {
        const salesRepo = manager.getRepository(Sale);

        const sale = await salesRepo.save(
          salesRepo.create({
            createdBy,
            customerName: dto.customerName,
            vesselName: dto.vesselName ?? null,
            status: SaleStatus.PENDING,
            evidenceImagePath: dto.evidenceImagePath ?? null,
            customerPhone: dto.customerPhone ?? null,
            customerTaxId: dto.customerTaxId ?? null,
            customerAddress: dto.customerAddress ?? null,
            paymentMethod: dto.paymentMethod ?? null,
            note: dto.note ?? null,
            companyId: dto.companyId ?? null,
            creditDays: due.creditDays,
            dueAt: due.dueAt,
            discountPercent: dto.discountPercent !== undefined ? dto.discountPercent.toString() : null,
          }),
        );

        await this.insertLines(manager, sale.id, dto.lines);
        return sale.id;
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      rethrowDbError(error);
    }

    // Re-read so the trigger-set invoice number and the database-computed totals are in the response.
    const { lines, ...sale } = await this.findOne(saleId);
    return { sale, lines };
  }

  // Payment due date and credit days are both stored: dueAt (date, or date-time with offset) and/or creditDays may be sent,
  // the other is derived (a date-only value uses 00:00 Bangkok time, today means now); if both are sent they must agree.
  private resolveDue(dueAtInput: string | undefined, creditDaysInput: number | undefined): { dueAt: Date; creditDays: number } {
    const now = new Date();
    const todayKey = toBangkokDateKey(now);
    let dueAt: Date;
    if (dueAtInput !== undefined) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(dueAtInput)) {
        dueAt = dueAtInput === todayKey ? now : new Date(`${dueAtInput}T00:00:00+07:00`);
      } else if (/(Z|[+-]\d{2}:\d{2})$/.test(dueAtInput)) {
        dueAt = new Date(dueAtInput);
      } else {
        throw new BadRequestException('dueAt must be a date (YYYY-MM-DD) or a date-time with a time zone offset');
      }
      if (Number.isNaN(dueAt.getTime())) throw new BadRequestException('dueAt is not a valid date');
    } else {
      dueAt = new Date(now.getTime() + (creditDaysInput ?? 0) * 86_400_000);
    }
    const days = daysBetweenBangkokDateKeys(todayKey, toBangkokDateKey(dueAt));
    if (days < 0) throw new BadRequestException('dueAt cannot be in the past');
    if (days === 0 && dueAt < now) dueAt = now;
    if (dueAtInput !== undefined && creditDaysInput !== undefined && creditDaysInput !== days) {
      throw new BadRequestException(`creditDays (${creditDaysInput}) does not match dueAt (${days} days from today)`);
    }
    return { dueAt, creditDays: days };
  }

  // Shared by createSale() and resubmitSale(): validates each part, snapshots the master price and inserts the line,
  // which makes the sale_lines trigger reserve stock (FIFO); an insufficient-stock error aborts the caller's transaction.
  private async insertLines(manager: EntityManager, saleId: string, lineDtos: CreateSaleDto['lines']): Promise<SaleLine[]> {
    const itemsRepo = manager.getRepository(InventoryItem);
    const linesRepo = manager.getRepository(SaleLine);
    const lines: SaleLine[] = [];
    for (const lineDto of lineDtos) {
      const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
      if (!part) throw new NotFoundException(`Part ${lineDto.partId} not found`);
      if (!part.isActive) {
        throw new BadRequestException(`Part ${lineDto.partId} is deactivated and cannot be issued`, {
          errorCode: 'PART_INACTIVE',
        });
      }

      // Original price is the master price at that time; sold price equals it when not changed.
      const originalPrice = Number(part.unitPrice);
      const soldPrice = lineDto.soldPrice ?? originalPrice;

      const saved = await linesRepo.save(
        linesRepo.create({
          saleId,
          partId: lineDto.partId,
          quantity: lineDto.quantity.toString(),
          originalPrice: originalPrice.toString(),
          soldPrice: soldPrice.toString(),
          discountPercent: lineDto.discountPercent !== undefined ? lineDto.discountPercent.toString() : null,
        }),
      );
      // Re-fetch because line_total is a database-generated column.
      lines.push((await linesRepo.findOne({ where: { id: saved.id } }))!);
    }
    return lines;
  }

  // claude_prompt.txt ("Round 7"), Task 7: same as RequisitionsService's
  // own attachNames() -- createdByName/reviewedByName from core.users,
  // read-only.
  private async attachNames(sales: Sale[]): Promise<Sale[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(
      manager, sales, (s) => s.createdBy,
      (s, name) => (s.createdByName = name),
      (s, nickname) => (s.createdByNickname = nickname),
    );
    await attachUserNames(
      manager, sales, (s) => s.reviewedBy,
      (s, name) => (s.reviewedByName = name),
      (s, nickname) => (s.reviewedByNickname = nickname),
    );
    return sales;
  }

  // Totals, due date and delivery state come from v_sale_totals / sale_deliveries so the numbers are never recomputed here.
  private async attachInvoiceData(sales: Sale[]): Promise<Sale[]> {
    if (sales.length === 0) return sales;
    const ids = sales.map((s) => s.id);
    const totalRows: {
      sale_id: string; lines_subtotal: string; discount_amount: string; net_total: string;
      card_fee_amount: string; grand_total: string; due_date: string;
    }[] = await this.dataSource.query(
      `
      SELECT t.sale_id, t.lines_subtotal, t.discount_amount, t.net_total, t.card_fee_amount, t.grand_total,
             (COALESCE(s.due_at, s.created_at + s.credit_days * interval '1 day') AT TIME ZONE 'Asia/Bangkok')::date::text AS due_date
      FROM inventory.v_sale_totals t
      JOIN inventory.sales s ON s.id = t.sale_id
      WHERE t.sale_id = ANY($1)
      `,
      [ids],
    );
    const deliveryRows: { sale_id: string; delivered_by: string; delivered_at: Date }[] = await this.dataSource.query(
      `SELECT sale_id, delivered_by, delivered_at FROM inventory.sale_deliveries WHERE sale_id = ANY($1)`,
      [ids],
    );
    const paymentsBySale = await loadPaymentSummaries(this.dataSource, ids);
    const totalsBySale = new Map(totalRows.map((r) => [r.sale_id, r]));
    const deliveryBySale = new Map(deliveryRows.map((r) => [r.sale_id, r]));
    for (const sale of sales) {
      const t = totalsBySale.get(sale.id);
      const totals: SaleTotals | undefined = t && {
        linesSubtotal: t.lines_subtotal,
        discountAmount: t.discount_amount,
        netTotal: t.net_total,
        cardFeeAmount: t.card_fee_amount,
        grandTotal: t.grand_total,
      };
      sale.totals = totals;
      sale.dueDate = t?.due_date ?? null;
      const d = deliveryBySale.get(sale.id);
      sale.deliveredAt = d?.delivered_at ?? null;
      sale.deliveredBy = d?.delivered_by ?? null;
      const p = paymentsBySale.get(sale.id);
      sale.paymentStatus = p?.paymentStatus;
      sale.paidTotal = p?.paidTotal;
      sale.balanceDue = p?.balanceDue;
      sale.paymentCount = p?.paymentCount;
    }
    return sales;
  }

  async findAll(): Promise<Sale[]> {
    await this.requestExpiryService.expireStaleRequests();
    const sales = await this.dataSource.getRepository(Sale).find({ order: { createdAt: 'DESC' } });
    await this.attachInvoiceData(sales);
    return this.attachNames(sales);
  }

  async findOne(id: string): Promise<Sale & { lines: SaleLine[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const sale = await this.dataSource.getRepository(Sale).findOne({ where: { id } });
    if (!sale) throw new NotFoundException(`Sale ${id} not found`);
    await this.attachNames([sale]);
    await this.attachInvoiceData([sale]);
    const lines = await this.dataSource.getRepository(SaleLine).find({ where: { saleId: id }, order: { createdAt: 'ASC' } });
    const lineTotals: { sale_line_id: string; line_discount_amount: string; line_net: string }[] = await this.dataSource.query(
      `SELECT sale_line_id, line_discount_amount, line_net FROM inventory.v_sale_line_totals WHERE sale_id = $1`,
      [id],
    );
    const totalsByLine = new Map(lineTotals.map((r) => [r.sale_line_id, r]));
    for (const line of lines) {
      const t = totalsByLine.get(line.id);
      line.lineDiscountAmount = t?.line_discount_amount;
      line.lineNet = t?.line_net;
    }
    sale.rejections = await this.dataSource.query(
      `
      SELECT id, remark, rejected_by AS "rejectedBy", rejected_at AS "rejectedAt"
      FROM inventory.sale_rejections WHERE sale_id = $1 ORDER BY rejected_at DESC
      `,
      [id],
    );
    return { ...sale, lines };
  }

  // claude_prompt.txt ("Round 4: Approval routes"): now wired to
  // POST /inventory/sales/:id/approve, JwtAuthGuard only. "Run the
  // existing expiry-on-read function before approving."
  async approveSale(id: string, reviewedBy: string): Promise<Sale> {
    await this.requestExpiryService.expireStaleRequests();
    const repo = this.dataSource.getRepository(Sale);
    const sale = await repo.findOne({ where: { id } });
    if (!sale) throw new NotFoundException(`Sale ${id} not found`);
    if (sale.status !== SaleStatus.PENDING) {
      throw new BadRequestException('Only a pending sale can be approved');
    }
    sale.status = SaleStatus.APPROVED;
    sale.reviewedBy = reviewedBy;
    sale.reviewedAt = new Date();
    try {
      // inventory.sales_on_status_change (database trigger) does the
      // real work on this same UPDATE: rejects if now() is past
      // expires_at, posts the stock_ledger rows, flips the consumed
      // reservations.
      return await repo.save(sale);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("Round 4: Approval routes"): now wired to
  // POST /inventory/sales/:id/reject. No expiry-flip call here -- only
  // ordered "before approving" (same reasoning as rejectRequisition()).
  async rejectSale(id: string, reviewedBy: string, remark?: string): Promise<Sale> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(Sale);
        const sale = await repo.findOne({ where: { id } });
        if (!sale) throw new NotFoundException(`Sale ${id} not found`);
        if (sale.status !== SaleStatus.PENDING) {
          throw new BadRequestException('Only a pending sale can be rejected');
        }
        sale.status = SaleStatus.REJECTED;
        sale.reviewedBy = reviewedBy;
        sale.reviewedAt = new Date();
        const saved = await repo.save(sale);
        if (remark && remark.trim() !== '') {
          await manager.query(
            `INSERT INTO inventory.sale_rejections (sale_id, remark, rejected_by) VALUES ($1, $2, $3)`,
            [id, remark.trim(), reviewedBy],
          );
        }
        return saved;
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      rethrowDbError(error);
    }
  }

  // Edits a rejected sale in place and sends it back for approval: lines are replaced (stock is reserved again),
  // the 24-hour window restarts and the invoice number and company stay as issued.
  async resubmitSale(id: string, dto: CreateSaleDto): Promise<Sale & { lines: SaleLine[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const due = this.resolveDue(dto.dueAt, dto.creditDays);
    try {
      await this.dataSource.transaction(async (manager) => {
        const sale = await manager.getRepository(Sale).findOne({ where: { id } });
        if (!sale) throw new NotFoundException(`Sale ${id} not found`);
        if (sale.status !== SaleStatus.REJECTED) {
          throw new BadRequestException('Only a rejected sale can be edited and resubmitted');
        }
        if (dto.companyId !== undefined && dto.companyId !== sale.companyId) {
          throw new BadRequestException('The company of a sale cannot be changed after it is created');
        }
        await manager.getRepository(SaleLine).delete({ saleId: id });
        await manager.query(
          `
          UPDATE inventory.sales
          SET customer_name = $2, vessel_name = $3, customer_phone = $4, customer_tax_id = $5, customer_address = $6,
              payment_method = $7, note = $8, evidence_image_path = $9, credit_days = $10, discount_percent = $11, due_at = $12,
              status = 'pending', reviewed_by = NULL, reviewed_at = NULL, expires_at = now() + interval '24 hours'
          WHERE id = $1
          `,
          [
            id,
            dto.customerName,
            dto.vesselName ?? null,
            dto.customerPhone ?? null,
            dto.customerTaxId ?? null,
            dto.customerAddress ?? null,
            dto.paymentMethod ?? null,
            dto.note ?? null,
            dto.evidenceImagePath ?? null,
            due.creditDays,
            dto.discountPercent ?? null,
            due.dueAt,
          ],
        );
        await this.insertLines(manager, id, dto.lines);
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      rethrowDbError(error);
    }
    return this.findOne(id);
  }

  // Records that the invoice of an approved sale was handed to the customer; approved sales are frozen, so this lives in its own table.
  async deliverSale(id: string, deliveredBy: string): Promise<Sale & { lines: SaleLine[] }> {
    const sale = await this.dataSource.getRepository(Sale).findOne({ where: { id } });
    if (!sale) throw new NotFoundException(`Sale ${id} not found`);
    if (sale.status !== SaleStatus.APPROVED) {
      throw new BadRequestException('Only an approved sale can be delivered');
    }
    try {
      await this.dataSource.query(`INSERT INTO inventory.sale_deliveries (sale_id, delivered_by) VALUES ($1, $2)`, [id, deliveredBy]);
    } catch (error) {
      rethrowDbError(error);
    }
    return this.findOne(id);
  }
}
