import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { SaleStatus } from './entities/sale.entity';
import { RecordSalePaymentDto } from './dto/sale-payment.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { attachUserNames } from '../../../common/attach-user-name.util';

export const MAX_DEPOSIT_ROUNDS = 5;
const CARD_METHODS = ['credit', 'credit_card'];

export type SalePaymentStatus = 'unpaid' | 'partially_paid' | 'paid';

export type SalePaymentSummary = {
  netTotal: string;
  paidTotal: string;
  balanceDue: string;
  paymentCount: number;
  paymentStatus: SalePaymentStatus;
};

type Queryable = Pick<EntityManager, 'query'>;

// Paid total / balance of each sale, from inventory.sale_payments rows that are
// neither a reversal nor reversed. Balance is against v_sale_totals.net_total (the
// card fee is charged per payment, never on the sale total here).
export async function loadPaymentSummaries(db: Queryable, saleIds: string[]): Promise<Map<string, SalePaymentSummary>> {
  if (saleIds.length === 0) return new Map();
  const rows: { sale_id: string; net_total: string; paid_total: string; balance_due: string; payment_count: number }[] = await db.query(
    `
    SELECT t.sale_id, t.net_total, a.paid_total, t.net_total - a.paid_total AS balance_due, a.payment_count
    FROM inventory.v_sale_totals t
    CROSS JOIN LATERAL (
        SELECT COALESCE(sum(p.amount), 0.00)::numeric(14,2) AS paid_total, count(p.id)::int AS payment_count
        FROM inventory.sale_payments p
        WHERE p.sale_id = t.sale_id AND p.reverses_payment_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM inventory.sale_payments r WHERE r.reverses_payment_id = p.id)
    ) a
    WHERE t.sale_id = ANY($1)
    `,
    [saleIds],
  );
  return new Map(
    rows.map((r) => {
      const paid = toCents(r.paid_total);
      const status: SalePaymentStatus = paid === 0 ? 'unpaid' : toCents(r.balance_due) <= 0 ? 'paid' : 'partially_paid';
      return [r.sale_id, { netTotal: r.net_total, paidTotal: r.paid_total, balanceDue: r.balance_due, paymentCount: r.payment_count, paymentStatus: status }];
    }),
  );
}

function toCents(value: string | number): number {
  return Math.round(Number(value) * 100);
}

@Injectable()
export class SalePaymentsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async list(saleId: string) {
    const [sale] = await this.dataSource.query(`SELECT id FROM inventory.sales WHERE id = $1`, [saleId]);
    if (!sale) throw new NotFoundException(`Sale ${saleId} not found`);
    const payments = await this.loadRows(this.dataSource.manager, saleId);
    const summary = (await loadPaymentSummaries(this.dataSource, [saleId])).get(saleId);
    return { payments, summary };
  }

  async record(saleId: string, dto: RecordSalePaymentDto, receivedBy: string) {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const sale = await this.lockSale(manager, saleId);
        if (sale.status !== SaleStatus.APPROVED) {
          throw new BadRequestException('Payments can only be recorded on an approved sale');
        }
        if (!sale.invoice_no) {
          throw new BadRequestException('This sale has no invoice number; a payment cannot be recorded');
        }
        const summary = (await loadPaymentSummaries(manager, [saleId])).get(saleId)!;
        const balance = toCents(summary.balanceDue);
        const amount = toCents(dto.amount);
        if (balance <= 0) throw new ConflictException('This sale is already fully paid');
        if (summary.paymentCount >= MAX_DEPOSIT_ROUNDS) {
          throw new ConflictException(`A sale can have at most ${MAX_DEPOSIT_ROUNDS} payment rounds`);
        }
        if (amount > balance) {
          throw new BadRequestException(`amount must not exceed the balance due (${summary.balanceDue})`);
        }
        // The last allowed round must close the whole balance.
        if (summary.paymentCount === MAX_DEPOSIT_ROUNDS - 1 && amount !== balance) {
          throw new BadRequestException(`Round ${MAX_DEPOSIT_ROUNDS} must pay the full balance due (${summary.balanceDue})`);
        }

        // Round = lowest round number not held by an active payment (a reversed round is free again).
        const used: { round_no: number }[] = await manager.query(
          `SELECT p.round_no FROM inventory.sale_payments p
           WHERE p.sale_id = $1 AND p.reverses_payment_id IS NULL
             AND NOT EXISTS (SELECT 1 FROM inventory.sale_payments r WHERE r.reverses_payment_id = p.id)`,
          [saleId],
        );
        const usedSet = new Set(used.map((u) => u.round_no));
        let roundNo = 1;
        while (usedSet.has(roundNo)) roundNo += 1;

        const [{ next_seq }] = await manager.query(
          `SELECT COALESCE(max(receipt_seq), 0) + 1 AS next_seq FROM inventory.sale_payments WHERE sale_id = $1`,
          [saleId],
        );
        const cardFee = CARD_METHODS.includes(dto.paymentMethod) ? Math.round((amount * 3) / 100) : 0;
        const [row] = await manager.query(
          `INSERT INTO inventory.sale_payments
             (sale_id, round_no, receipt_seq, receipt_no, amount, payment_method, card_fee_amount, amount_received,
              paid_at, reference, note, received_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, now()), $10, $11, $12)
           RETURNING id`,
          [
            saleId, roundNo, next_seq, `${sale.invoice_no}D${next_seq}`,
            (amount / 100).toFixed(2), dto.paymentMethod, (cardFee / 100).toFixed(2), ((amount + cardFee) / 100).toFixed(2),
            dto.paidAt ?? null, dto.reference ?? null, dto.note ?? null, receivedBy,
          ],
        );
        const payment = (await this.loadRows(manager, saleId)).find((p) => p.id === row.id);
        return { payment, summary: (await loadPaymentSummaries(manager, [saleId])).get(saleId) };
      });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  async reverse(saleId: string, paymentId: string, remark: string, receivedBy: string) {
    const note = remark?.trim();
    if (!note) throw new BadRequestException('remark is required');
    try {
      return await this.dataSource.transaction(async (manager) => {
        await this.lockSale(manager, saleId);
        const [target] = await manager.query(
          `SELECT p.*, EXISTS (SELECT 1 FROM inventory.sale_payments r WHERE r.reverses_payment_id = p.id) AS is_reversed
           FROM inventory.sale_payments p WHERE p.id = $1 AND p.sale_id = $2`,
          [paymentId, saleId],
        );
        if (!target) throw new NotFoundException(`Payment ${paymentId} not found on sale ${saleId}`);
        if (target.reverses_payment_id) throw new BadRequestException('A reversal entry cannot itself be reversed');
        if (target.is_reversed) throw new ConflictException(`Payment ${paymentId} is already reversed`);
        const [row] = await manager.query(
          `INSERT INTO inventory.sale_payments
             (sale_id, amount, payment_method, card_fee_amount, amount_received, note, received_by, reverses_payment_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          [saleId, target.amount, target.payment_method, target.card_fee_amount, target.amount_received, note, receivedBy, paymentId],
        );
        const reversal = (await this.loadRows(manager, saleId)).find((p) => p.id === row.id);
        return { reversal, summary: (await loadPaymentSummaries(manager, [saleId])).get(saleId) };
      });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  private async lockSale(manager: EntityManager, saleId: string): Promise<{ id: string; status: string; invoice_no: string | null }> {
    const [sale] = await manager.query(`SELECT id, status, invoice_no FROM inventory.sales WHERE id = $1 FOR UPDATE`, [saleId]);
    if (!sale) throw new NotFoundException(`Sale ${saleId} not found`);
    return sale;
  }

  private async loadRows(manager: EntityManager, saleId: string) {
    const rows: SalePaymentRecord[] = await manager.query(
      `
      SELECT p.id, p.sale_id AS "saleId", p.round_no AS "roundNo", p.receipt_no AS "receiptNo", p.amount,
             p.payment_method AS "paymentMethod", p.card_fee_amount AS "cardFeeAmount", p.amount_received AS "amountReceived",
             p.paid_at AS "paidAt", p.reference, p.note, p.received_by AS "receivedBy",
             p.reverses_payment_id AS "reversesPaymentId", r.id AS "reversedByPaymentId", (r.id IS NOT NULL) AS "isReversed",
             p.created_at AS "createdAt"
      FROM inventory.sale_payments p
      LEFT JOIN inventory.sale_payments r ON r.reverses_payment_id = p.id
      WHERE p.sale_id = $1
      ORDER BY p.created_at, p.id
      `,
      [saleId],
    );
    return attachUserNames(manager, rows, (r) => r.receivedBy, (r, name) => (r.receivedByName = name));
  }
}

export type SalePaymentRecord = {
  id: string;
  saleId: string;
  roundNo: number | null;
  receiptNo: string | null;
  amount: string;
  paymentMethod: string;
  cardFeeAmount: string;
  amountReceived: string;
  paidAt: Date;
  reference: string | null;
  note: string | null;
  receivedBy: string;
  receivedByName?: string | null;
  reversesPaymentId: string | null;
  reversedByPaymentId: string | null;
  isReversed: boolean;
  createdAt: Date;
};
