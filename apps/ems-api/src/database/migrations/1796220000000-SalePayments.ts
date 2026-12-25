import { MigrationInterface, QueryRunner } from 'typeorm';

// Deposit / installment payments of an inventory sale (at most 5 active rounds).
// Rows are append-only: a wrong payment is cancelled by a reversal row that points
// at it (reverses_payment_id), never updated or deleted.
// Payment row: round_no 1..5, receipt_seq (1, 2, 3 ... per sale, never reused) and
// receipt_no = sale invoice_no || 'D' || receipt_seq. Reversal row: no round/receipt,
// a remark in note. card_fee_amount is 3% of amount for card payments.
export class SalePayments1796220000000 implements MigrationInterface {
  name = 'SalePayments1796220000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE TABLE inventory.sale_payments (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id             uuid NOT NULL REFERENCES inventory.sales(id) ON DELETE RESTRICT,
    round_no            integer CHECK (round_no BETWEEN 1 AND 5),
    receipt_seq         integer CHECK (receipt_seq >= 1),
    receipt_no          text,
    amount              numeric(14,2) NOT NULL CHECK (amount > 0),
    payment_method      text NOT NULL CHECK (payment_method IN ('cash', 'transfer', 'credit', 'credit_card')),
    card_fee_amount     numeric(14,2) NOT NULL DEFAULT 0 CHECK (card_fee_amount >= 0),
    amount_received     numeric(14,2) NOT NULL,
    paid_at             timestamptz NOT NULL DEFAULT now(),
    reference           text,
    note                text,
    received_by         uuid NOT NULL REFERENCES core.users(id),
    reverses_payment_id uuid UNIQUE REFERENCES inventory.sale_payments(id) ON DELETE RESTRICT,
    created_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_sale_payments_amount_received CHECK (amount_received = amount + card_fee_amount),
    CONSTRAINT chk_sale_payments_kind CHECK (
        (reverses_payment_id IS NULL AND round_no IS NOT NULL AND receipt_seq IS NOT NULL AND receipt_no IS NOT NULL)
        OR (reverses_payment_id IS NOT NULL AND round_no IS NULL AND receipt_seq IS NULL AND receipt_no IS NULL
            AND btrim(COALESCE(note, '')) <> '')
    ),
    UNIQUE (sale_id, receipt_seq)
);
CREATE UNIQUE INDEX uq_sale_payments_receipt_no ON inventory.sale_payments (receipt_no) WHERE receipt_no IS NOT NULL;
CREATE INDEX idx_sale_payments_sale ON inventory.sale_payments (sale_id);
CREATE TRIGGER trg_sale_payments_append_only BEFORE UPDATE OR DELETE ON inventory.sale_payments
    FOR EACH ROW EXECUTE FUNCTION inventory.sale_records_reject_mutation();
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE inventory.sale_payments;`);
  }
}
