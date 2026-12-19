import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Sale, SaleStatus } from './entities/sale.entity';
import { SaleLine } from './entities/sale-line.entity';
import { CreateSaleDto } from './dto/create-sale.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { attachUserNames } from '../../../common/attach-user-name.util';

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

    try {
      return await this.dataSource.transaction(async (manager) => {
        const itemsRepo = manager.getRepository(InventoryItem);
        const salesRepo = manager.getRepository(Sale);
        const linesRepo = manager.getRepository(SaleLine);

        const sale = await salesRepo.save(
          salesRepo.create({
            createdBy,
            customerName: dto.customerName,
            vesselName: dto.vesselName ?? null,
            status: SaleStatus.PENDING,
            evidenceImagePath: dto.evidenceImagePath ?? null,
            // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
            // Implementation (Phase 1)"): same conditional-default
            // pattern as vesselName/evidenceImagePath immediately above.
            // note is read from dto.note only -- never from dto.vesselName
            // or vice versa, per that task's explicit independence
            // requirement.
            customerPhone: dto.customerPhone ?? null,
            customerTaxId: dto.customerTaxId ?? null,
            customerAddress: dto.customerAddress ?? null,
            paymentMethod: dto.paymentMethod ?? null,
            note: dto.note ?? null,
          }),
        );

        const lines: SaleLine[] = [];
        for (const lineDto of dto.lines) {
          const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
          if (!part) throw new NotFoundException(`Part ${lineDto.partId} not found`);
          // claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2
          // Backend Workflow Implementation"), Part 2.4: same
          // enforcement and reasoning as requisitions.service.ts's own
          // createRequisition() -- inventory.items.is_active was never
          // enforced in this issue path before this round either.
          if (!part.isActive) {
            throw new BadRequestException(`Part ${lineDto.partId} is deactivated and cannot be issued`, {
              errorCode: 'PART_INACTIVE',
            });
          }

          // claude_prompt.txt (Round 1): "original price (from master at
          // that time) and sold price (equal if not changed)."
          const originalPrice = Number(part.unitPrice);
          const soldPrice = lineDto.soldPrice ?? originalPrice;

          const saved = await linesRepo.save(
            linesRepo.create({
              saleId: sale.id,
              partId: lineDto.partId,
              quantity: lineDto.quantity.toString(),
              originalPrice: originalPrice.toString(),
              soldPrice: soldPrice.toString(),
            }),
          );
          // Re-fetch rather than returning `saved` as-is -- line_total is
          // a database-generated column, and (same lesson as
          // item-lots.service.ts's create(), found there) TypeORM would
          // otherwise echo back the caller's own unformatted numbers for
          // the other fields too.
          lines.push((await linesRepo.findOne({ where: { id: saved.id } }))!);
        }

        return { sale, lines };
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      rethrowDbError(error);
    }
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

  // claude_prompt.txt ("Align stock_invoices with the stock-system form,
  // add invoice routes and permissions in ems-backend, hide invoice sales
  // from the Approval Center"), section 4: read-only, derived from
  // stock_invoices.invoices.sale_id -- no FK/relation exists between the
  // two schemas, so this is a plain query, not a join the ORM can express.
  private async attachInvoiceIds(sales: Sale[]): Promise<Sale[]> {
    if (sales.length === 0) return sales;
    const rows: { id: string; sale_id: string }[] = await this.dataSource.query(
      `SELECT id, sale_id FROM stock_invoices.invoices WHERE sale_id = ANY($1)`,
      [sales.map((s) => s.id)],
    );
    const bySaleId = new Map(rows.map((r) => [r.sale_id, r.id]));
    for (const sale of sales) {
      sale.invoiceId = bySaleId.get(sale.id) ?? null;
    }
    return sales;
  }

  async findAll(): Promise<Sale[]> {
    await this.requestExpiryService.expireStaleRequests();
    const sales = await this.dataSource.getRepository(Sale).find({ order: { createdAt: 'DESC' } });
    await this.attachInvoiceIds(sales);
    return this.attachNames(sales);
  }

  async findOne(id: string): Promise<Sale & { lines: SaleLine[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const sale = await this.dataSource.getRepository(Sale).findOne({ where: { id } });
    if (!sale) throw new NotFoundException(`Sale ${id} not found`);
    await this.attachInvoiceIds([sale]);
    await this.attachNames([sale]);
    const lines = await this.dataSource.getRepository(SaleLine).find({ where: { saleId: id } });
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
  async rejectSale(id: string, reviewedBy: string): Promise<Sale> {
    const repo = this.dataSource.getRepository(Sale);
    const sale = await repo.findOne({ where: { id } });
    if (!sale) throw new NotFoundException(`Sale ${id} not found`);
    if (sale.status !== SaleStatus.PENDING) {
      throw new BadRequestException('Only a pending sale can be rejected');
    }
    sale.status = SaleStatus.REJECTED;
    sale.reviewedBy = reviewedBy;
    sale.reviewedAt = new Date();
    try {
      return await repo.save(sale);
    } catch (error) {
      rethrowDbError(error);
    }
  }
}
