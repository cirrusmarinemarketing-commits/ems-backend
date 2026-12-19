import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { InventoryItem } from '../items/entities/inventory-item.entity';
import { Unit } from '../units/entities/unit.entity';
import { StockInvoice, StockInvoicePaymentMethod, StockInvoiceStatus } from './entities/stock-invoice.entity';
import { StockInvoiceLine } from './entities/stock-invoice-line.entity';
import { StockInvoiceLineCost } from './entities/stock-invoice-line-cost.entity';
import { StockInvoiceRejection } from './entities/stock-invoice-rejection.entity';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto, UpdateInvoiceLineDto } from './dto/update-invoice.dto';
import { RejectInvoiceDto } from './dto/reject-invoice.dto';
import { rethrowDbError } from '../../../common/db-error.util';

// claude_prompt.txt ("Align stock_invoices with the stock-system form,
// add invoice routes and permissions in ems-backend, hide invoice sales
// from the Approval Center"), sections 1-2. Every status rule, the
// content-freeze while non-draft, invoice_no generation, sale/sale_line
// creation and FIFO stock reservation on submit, and the cost snapshot on
// approve are all enforced by existing or newly added database triggers
// (stock_invoices.invoices_before_update(),
// stock_invoices.invoices_generate_invoice_no(),
// stock_invoices.invoice_lines_guard()) -- this service never re-implements
// any of that; it loads a row, sets the fields the task describes, calls
// save()/update(), and translates whatever the trigger raises via
// rethrowDbError (insufficient stock on submit surfaces as a 400 this way,
// same as inventory/sales's own createSale()).
@Injectable()
export class InvoicesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // "The backend splits it at the first run of whitespace: the first part
  // goes to customer_first_name, the rest (trimmed) to customer_last_name,
  // and customer_last_name stays NULL when there is no second part."
  private splitCustomerName(customerName: string): { firstName: string; lastName: string | null } {
    const trimmed = customerName.trim();
    const match = trimmed.match(/^(\S+)\s+(.*)$/);
    if (!match) return { firstName: trimmed, lastName: null };
    const lastName = match[2].trim();
    return { firstName: match[1], lastName: lastName === '' ? null : lastName };
  }

  // "Payment method: ... its 'credit' option is labeled 'Credit Card (+3%
  // Fee)', so map that value to the enum value credit_card."
  private mapPaymentMethod(paymentMethod: 'cash' | 'transfer' | 'credit'): StockInvoicePaymentMethod {
    return paymentMethod === 'credit' ? StockInvoicePaymentMethod.CREDIT_CARD : (paymentMethod as StockInvoicePaymentMethod);
  }

  async createDraft(dto: CreateInvoiceDto, issuedBy: string): Promise<StockInvoice> {
    const { firstName, lastName } = this.splitCustomerName(dto.customerName);
    const creditDays = dto.creditDays ?? 0;
    const dueAt = new Date(Date.now() + creditDays * 24 * 60 * 60 * 1000);

    const repo = this.dataSource.getRepository(StockInvoice);
    const entity = repo.create({
      companyId: dto.companyId,
      issuedBy,
      status: StockInvoiceStatus.DRAFT,
      customerFirstName: firstName,
      customerLastName: lastName,
      customerPhone: dto.customerPhone ?? null,
      customerAddress: dto.customerAddress ?? null,
      customerTaxId: dto.customerTaxId ?? null,
      paymentMethod: this.mapPaymentMethod(dto.paymentMethod),
      creditDays,
      dueAt,
      discountType: dto.discountPercent !== undefined ? 'percent' : null,
      discountValue: dto.discountPercent !== undefined ? dto.discountPercent.toString() : null,
      notes: dto.notes ?? null,
    });
    try {
      return await repo.save(entity);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async findAll(): Promise<StockInvoice[]> {
    return this.dataSource.getRepository(StockInvoice).find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<StockInvoice & { lines: StockInvoiceLine[]; lineCosts: StockInvoiceLineCost[] }> {
    const invoice = await this.dataSource.getRepository(StockInvoice).findOne({ where: { id } });
    if (!invoice) throw new NotFoundException(`Invoice ${id} not found`);
    const lines = await this.dataSource.getRepository(StockInvoiceLine).find({ where: { invoiceId: id }, order: { lineNo: 'ASC' } });

    // "include the line cost snapshot rows once approved" -- empty before
    // approval since the trigger only inserts them on draft -> ... ->
    // approved (no row exists until then).
    let lineCosts: StockInvoiceLineCost[] = [];
    if (lines.length > 0) {
      const lineIds = lines.map((l) => l.id);
      lineCosts = await this.dataSource
        .getRepository(StockInvoiceLineCost)
        .createQueryBuilder('c')
        .where('c.invoice_line_id IN (:...lineIds)', { lineIds })
        .getMany();
    }
    return { ...invoice, lines, lineCosts };
  }

  private assertDraft(invoice: StockInvoice) {
    if (invoice.status !== StockInvoiceStatus.DRAFT) {
      throw new BadRequestException(`Invoice ${invoice.invoiceNo} can only be updated while in draft (status: ${invoice.status})`);
    }
  }

  // "Update draft only (header and lines; lines can be added, changed, and
  // removed while draft)." Header fields are set only when present in the
  // DTO (omitted = unchanged); lines, when present, replace the full set.
  async updateDraft(id: string, dto: UpdateInvoiceDto, userId: string): Promise<StockInvoice & { lines: StockInvoiceLine[] }> {
    void userId; // not needed for a draft-only header/line edit; kept for signature symmetry with the other actions
    try {
      await this.dataSource.transaction(async (manager) => {
        const invoicesRepo = manager.getRepository(StockInvoice);
        const linesRepo = manager.getRepository(StockInvoiceLine);
        const itemsRepo = manager.getRepository(InventoryItem);
        const unitsRepo = manager.getRepository(Unit);

        const invoice = await invoicesRepo.findOne({ where: { id } });
        if (!invoice) throw new NotFoundException(`Invoice ${id} not found`);
        this.assertDraft(invoice);

        const headerPatch: Partial<StockInvoice> = {};
        if (dto.customerName !== undefined) {
          const { firstName, lastName } = this.splitCustomerName(dto.customerName);
          headerPatch.customerFirstName = firstName;
          headerPatch.customerLastName = lastName;
        }
        if (dto.customerPhone !== undefined) headerPatch.customerPhone = dto.customerPhone;
        if (dto.customerAddress !== undefined) headerPatch.customerAddress = dto.customerAddress;
        if (dto.customerTaxId !== undefined) headerPatch.customerTaxId = dto.customerTaxId;
        if (dto.paymentMethod !== undefined) headerPatch.paymentMethod = this.mapPaymentMethod(dto.paymentMethod);
        if (dto.creditDays !== undefined) {
          headerPatch.creditDays = dto.creditDays;
          headerPatch.dueAt = new Date(Date.now() + dto.creditDays * 24 * 60 * 60 * 1000);
        }
        if (dto.discountPercent !== undefined) {
          headerPatch.discountType = 'percent';
          headerPatch.discountValue = dto.discountPercent.toString();
        }
        if (dto.notes !== undefined) headerPatch.notes = dto.notes;

        if (Object.keys(headerPatch).length > 0) {
          await invoicesRepo.update({ id }, headerPatch);
        }

        if (dto.lines !== undefined) {
          const existingLines = await linesRepo.find({ where: { invoiceId: id } });
          const submittedIds = new Set(dto.lines.filter((l) => l.id).map((l) => l.id));

          for (const existing of existingLines) {
            if (!submittedIds.has(existing.id)) {
              await linesRepo.delete({ id: existing.id });
            }
          }

          let nextLineNo = existingLines.reduce((max, l) => Math.max(max, l.lineNo), 0) + 1;
          for (const lineDto of dto.lines) {
            if (lineDto.id) {
              await this.applyLinePatch(linesRepo, itemsRepo, unitsRepo, lineDto, { id: lineDto.id });
            } else {
              await this.applyLinePatch(linesRepo, itemsRepo, unitsRepo, lineDto, { invoiceId: id, lineNo: nextLineNo });
              nextLineNo += 1;
            }
          }
        }
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      rethrowDbError(error);
    }
    return this.findOne(id);
  }

  // Shared by both the "update an existing line" and "insert a new line"
  // cases: fills the snapshot columns (stock_code, description, unit_name,
  // original_price) from inventory.items (+ inventory.units for the unit
  // name) and writes the user-edited unit_price into unit_price.
  private async applyLinePatch(
    linesRepo: Repository<StockInvoiceLine>,
    itemsRepo: Repository<InventoryItem>,
    unitsRepo: Repository<Unit>,
    lineDto: UpdateInvoiceLineDto,
    identity: { id: string } | { invoiceId: string; lineNo: number },
  ): Promise<void> {
    const item = await itemsRepo.findOne({ where: { id: lineDto.itemId } });
    if (!item) throw new NotFoundException(`Item ${lineDto.itemId} not found`);
    let unitName: string | null = null;
    if (item.unitId) {
      const unit = await unitsRepo.findOne({ where: { id: item.unitId } });
      unitName = unit?.name ?? null;
    }
    const originalPrice = Number(item.unitPrice);
    const unitPrice = lineDto.unitPrice ?? originalPrice;

    const values: Partial<StockInvoiceLine> = {
      itemId: lineDto.itemId,
      stockCode: item.stockCode,
      description: item.description,
      unitName,
      quantity: lineDto.quantity.toString(),
      originalPrice: originalPrice.toString(),
      unitPrice: unitPrice.toString(),
      discountType: lineDto.discountPercent !== undefined ? 'percent' : null,
      discountValue: lineDto.discountPercent !== undefined ? lineDto.discountPercent.toString() : null,
    };

    if ('id' in identity) {
      await linesRepo.update({ id: identity.id }, values);
    } else {
      await linesRepo.save(linesRepo.create({ ...values, invoiceId: identity.invoiceId, lineNo: identity.lineNo }));
    }
  }

  private async loadForTransition(id: string): Promise<StockInvoice> {
    const invoice = await this.dataSource.getRepository(StockInvoice).findOne({ where: { id } });
    if (!invoice) throw new NotFoundException(`Invoice ${id} not found`);
    return invoice;
  }

  // "Rely on the existing database triggers for status rules... translate
  // their exceptions into proper HTTP errors (insufficient stock on submit
  // must come through as a clear error)." No pre-check of the current
  // status here -- stock_invoices.invoices_before_update() already raises
  // 'Invalid invoice status change' / 'Invoice % has no lines' /
  // 'Insufficient available stock' as needed, all translated by
  // rethrowDbError.
  async submit(id: string): Promise<StockInvoice> {
    const invoice = await this.loadForTransition(id);
    const repo = this.dataSource.getRepository(StockInvoice);
    invoice.status = StockInvoiceStatus.PENDING_APPROVAL;
    try {
      return await repo.save(invoice);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  // "Approve sets reviewed_by from the current user in the same update
  // (the trigger requires it)."
  async approve(id: string, reviewedBy: string): Promise<StockInvoice> {
    const invoice = await this.loadForTransition(id);
    const repo = this.dataSource.getRepository(StockInvoice);
    invoice.status = StockInvoiceStatus.APPROVED;
    invoice.reviewedBy = reviewedBy;
    invoice.reviewedAt = new Date();
    try {
      return await repo.save(invoice);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  // "Reject (body must contain the remark; writes the reject log row in
  // the same transaction as the status change)."
  async reject(id: string, dto: RejectInvoiceDto, rejectedBy: string): Promise<StockInvoice> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const invoicesRepo = manager.getRepository(StockInvoice);
        const rejectionsRepo = manager.getRepository(StockInvoiceRejection);
        const invoice = await invoicesRepo.findOne({ where: { id } });
        if (!invoice) throw new NotFoundException(`Invoice ${id} not found`);

        invoice.status = StockInvoiceStatus.DRAFT;
        invoice.reviewedBy = rejectedBy;
        invoice.reviewedAt = new Date();
        const saved = await invoicesRepo.save(invoice);

        await rejectionsRepo.save(
          rejectionsRepo.create({ invoiceId: id, remark: dto.remark, rejectedBy }),
        );
        return saved;
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      rethrowDbError(error);
    }
  }

  async cancel(id: string, userId: string): Promise<StockInvoice> {
    const invoice = await this.loadForTransition(id);
    const repo = this.dataSource.getRepository(StockInvoice);
    invoice.status = StockInvoiceStatus.CANCELLED;
    invoice.reviewedBy = userId;
    invoice.reviewedAt = new Date();
    try {
      return await repo.save(invoice);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  async deliver(id: string): Promise<StockInvoice> {
    const invoice = await this.loadForTransition(id);
    const repo = this.dataSource.getRepository(StockInvoice);
    invoice.status = StockInvoiceStatus.DELIVERED;
    try {
      return await repo.save(invoice);
    } catch (error) {
      rethrowDbError(error);
    }
  }
}
