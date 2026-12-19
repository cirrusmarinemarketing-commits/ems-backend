import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Align stock_invoices with the stock-system form..."),
// section 1 (a-f). Timestamp chosen after the two existing stock_invoices
// migrations (1796209000000, 1796210000000), same file/class naming and
// single-queryRunner.query() convention. NOT RUN by this task -- the owner
// runs `npm run migration:run` himself, per this task's own instruction.
//
// Checked before writing (against database/schema_dump_66(with_data).sql,
// confirmed the newest dump in the repo): stock_invoices.invoices,
// .invoice_lines, .invoice_line_costs, .payments all currently have 0
// rows (scanned each table's own COPY ... FROM stdin block). So (d)'s
// invoice_no replacement rewrites no existing data, and every ALTER TABLE
// ADD COLUMN below adds to an empty table.
//
// (c) card fee / grand total: net_total is itself a GENERATED ALWAYS AS
// (...) STORED column (1796209000000's own up()) -- Postgres does not
// allow a generated column's expression to reference another generated
// column of the same table. card_fee_amount and grand_total below each
// inline net_total's own CASE expression directly (copied verbatim from
// 1796209000000's up(), not re-derived) instead of writing `net_total` as
// a bare identifier, so both only reference real (non-generated) columns:
// lines_subtotal, lines_discount_total, discount_type, discount_value,
// payment_method. The 3% rate is hardcoded in the expression (3.00,
// matching payments.card_surcharge_rate's own value) rather than added as
// a third column -- the task asked for exactly two new columns here.
//
// (d) invoice_no: cannot be a column DEFAULT (a DEFAULT expression has no
// access to sibling columns of the row being inserted, and the number
// depends on NEW.company_id). Implemented as a BEFORE INSERT trigger that
// sets NEW.invoice_no directly. Concurrency: the trigger does a race-safe
// INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING against a new small
// counter table (stock_invoices.invoice_no_counters, keyed on
// (company_letter, year_month)), inside the same transaction as the row
// insert -- Postgres's row-level lock on the conflicting key serializes
// concurrent inserts for the same company+month, so invoice_no can never
// duplicate. Past 99 invoices in a month: lpad() is only a minimum width,
// so seq 100+ simply produces a 3-digit (or more) tail instead of
// wrapping or colliding -- never a duplicate, just a longer string
// (invoice_no has no fixed-length constraint, only NOT NULL UNIQUE, which
// is untouched). Company letter comes from core.companies.barcode_letter
// (confirmed against actual data: 3 rows, all active, letters A/M/S,
// matching the frontend's hardcoded list) -- not the frontend's
// toCompanyShortCode() code-prefix fallback, which is unreachable for
// this dataset since all 3 rows already have barcode_letter populated.
// Date/month boundary: `now() AT TIME ZONE 'Asia/Bangkok'`, explicit and
// independent of whatever the Postgres session's own TimeZone setting is
// -- grep of the repo's config/.env/docker-compose files for TZ/PGTZ/
// timezone found no setting, so the session's configured timezone could
// not be confirmed directly (no live DB connection was used this round
// either); the explicit AT TIME ZONE conversion makes that unnecessary
// for correctness. No existing NOT NULL constraint needed relaxing for an
// early draft insert: company_id, customer_first_name, due_at and
// payment_method are the only NOT NULL columns besides invoice_no/status/
// issued_by, and the task's own draft flow (company, customer details,
// payment method, due date known before any line exists) already supplies
// all of them.
//
// (e) BEFORE DELETE triggers: a new one on invoices (new function,
// unconditional RAISE EXCEPTION). invoice_line_costs reuses the EXISTING
// stock_invoices.line_costs_reject_mutation() function (already created by
// 1796210000000, already blocks UPDATE unconditionally) -- this migration
// only adds a second trigger on that table, BEFORE DELETE, pointing at the
// same existing function; 1796210000000 itself is not touched. invoice_lines
// is deliberately left alone: its existing trg_stock_invoice_lines_guard
// (BEFORE INSERT OR DELETE OR UPDATE OF ..., from 1796209000000) already
// allows row removal only while the parent invoice is status = 'draft',
// which is exactly the one exception the task describes.
//
// (f) invoice_rejections: new append-only table (remark NOT NULL and
// non-empty via CHECK), UPDATE/DELETE blocked by a new reject-mutation
// trigger function, same shape as payments_reject_mutation(). Rows are
// written by the application (ems-backend's reject() service method, in
// the same transaction as the invoices.status UPDATE) -- there is no
// trigger that writes this table automatically from here.
export class StockInvoicesFormAlignment1796211000000 implements MigrationInterface {
  name = 'StockInvoicesFormAlignment1796211000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
-- =====================================================================
-- (a) customer_phone
-- =====================================================================
ALTER TABLE stock_invoices.invoices ADD COLUMN customer_phone text;

-- =====================================================================
-- (b) credit_days -- 0 means pay immediately; due_at is unchanged and is
-- still computed/stored by the application (creation time + credit_days).
-- =====================================================================
ALTER TABLE stock_invoices.invoices
    ADD COLUMN credit_days integer NOT NULL DEFAULT 0 CHECK (credit_days >= 0);

-- =====================================================================
-- (c) card fee amount + grand total.
-- Both expressions inline net_total's own CASE (copied from
-- 1796209000000's up()) because a generated column cannot reference
-- another generated column (net_total). 3% is hardcoded, matching
-- payments.card_surcharge_rate's value (3.00); no new rate column is
-- added, per the task's "two separate columns" instruction.
-- =====================================================================
ALTER TABLE stock_invoices.invoices ADD COLUMN card_fee_amount numeric(14,2)
    GENERATED ALWAYS AS (
        CASE
            WHEN payment_method = 'credit_card' THEN round(
                (lines_subtotal - CASE
                    WHEN discount_value IS NULL THEN lines_discount_total
                    WHEN discount_type = 'percent' THEN round(lines_subtotal * discount_value / 100, 2)
                    ELSE discount_value
                END) * 3.00 / 100, 2)
            ELSE 0
        END
    ) STORED;

ALTER TABLE stock_invoices.invoices ADD COLUMN grand_total numeric(14,2)
    GENERATED ALWAYS AS (
        (lines_subtotal - CASE
            WHEN discount_value IS NULL THEN lines_discount_total
            WHEN discount_type = 'percent' THEN round(lines_subtotal * discount_value / 100, 2)
            ELSE discount_value
        END)
        + CASE
            WHEN payment_method = 'credit_card' THEN round(
                (lines_subtotal - CASE
                    WHEN discount_value IS NULL THEN lines_discount_total
                    WHEN discount_type = 'percent' THEN round(lines_subtotal * discount_value / 100, 2)
                    ELSE discount_value
                END) * 3.00 / 100, 2)
            ELSE 0
        END
    ) STORED;

-- =====================================================================
-- (d) invoice_no: drop the old 'INV-' + sequence default, replace with a
-- BEFORE INSERT trigger. Format: IJ + company letter + DDMMYYYY + 2-digit
-- (minimum) counter, counter per (company letter, year-month), Asia/Bangkok.
-- =====================================================================
ALTER TABLE stock_invoices.invoices ALTER COLUMN invoice_no DROP DEFAULT;
DROP SEQUENCE IF EXISTS stock_invoices.invoice_no_seq;

CREATE TABLE stock_invoices.invoice_no_counters (
    company_letter  char(1) NOT NULL,
    year_month      char(6) NOT NULL,
    next_seq        integer NOT NULL DEFAULT 1,
    PRIMARY KEY (company_letter, year_month)
);

CREATE FUNCTION stock_invoices.invoices_generate_invoice_no() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_letter  char(1);
    v_bkk_date date;
    v_ym      char(6);
    v_seq     integer;
BEGIN
    IF NEW.invoice_no IS NOT NULL THEN
        RETURN NEW;
    END IF;

    SELECT barcode_letter INTO v_letter FROM core.companies WHERE id = NEW.company_id;
    IF v_letter IS NULL THEN
        RAISE EXCEPTION 'Company % has no barcode_letter; cannot generate invoice number', NEW.company_id;
    END IF;

    v_bkk_date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
    v_ym := to_char(v_bkk_date, 'YYYYMM');

    INSERT INTO stock_invoices.invoice_no_counters AS c (company_letter, year_month, next_seq)
    VALUES (v_letter, v_ym, 1)
    ON CONFLICT (company_letter, year_month)
    DO UPDATE SET next_seq = c.next_seq + 1
    RETURNING next_seq INTO v_seq;

    NEW.invoice_no := 'IJ' || v_letter || to_char(v_bkk_date, 'DDMMYYYY') || lpad(v_seq::text, 2, '0');
    RETURN NEW;
END $$;

CREATE TRIGGER trg_stock_invoices_generate_invoice_no
    BEFORE INSERT ON stock_invoices.invoices
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.invoices_generate_invoice_no();

-- =====================================================================
-- (e) BEFORE DELETE: unconditional block on invoices and invoice_line_costs.
-- invoice_lines is left alone (its existing draft-only guard already
-- handles the one allowed exception).
-- =====================================================================
CREATE FUNCTION stock_invoices.invoices_reject_delete() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Invoices cannot be deleted, in any status';
END $$;

CREATE TRIGGER trg_stock_invoices_reject_delete
    BEFORE DELETE ON stock_invoices.invoices
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.invoices_reject_delete();

CREATE TRIGGER trg_stock_invoice_line_costs_reject_delete
    BEFORE DELETE ON stock_invoices.invoice_line_costs
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.line_costs_reject_mutation();

-- =====================================================================
-- (f) invoice_rejections: append-only reject log.
-- =====================================================================
CREATE TABLE stock_invoices.invoice_rejections (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id  uuid NOT NULL REFERENCES stock_invoices.invoices(id) ON DELETE RESTRICT,
    remark      text NOT NULL CHECK (btrim(remark) <> ''),
    rejected_by uuid NOT NULL REFERENCES core.users(id),
    rejected_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_stock_invoice_rejections_invoice ON stock_invoices.invoice_rejections (invoice_id);

CREATE FUNCTION stock_invoices.invoice_rejections_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Invoice rejection log is append-only';
END $$;

CREATE TRIGGER trg_stock_invoice_rejections_append_only
    BEFORE UPDATE OR DELETE ON stock_invoices.invoice_rejections
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.invoice_rejections_reject_mutation();
`);
  }

  // Reverses up() in the opposite order: drop the reject log table first,
  // then the two new BEFORE DELETE triggers (the invoices one together
  // with its own function; the invoice_line_costs one is just the trigger
  // -- line_costs_reject_mutation() belongs to 1796210000000 and is not
  // dropped here), then the invoice_no trigger/function/counter table with
  // the old default + sequence restored exactly as 1796209000000 created
  // them, then the new columns. The table was empty when this migration
  // was written (reconfirmed above) and down() does not depend on that --
  // it only drops schema objects and restores the previous default, same
  // as 1796210000000's own down() precedent.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP TRIGGER IF EXISTS trg_stock_invoice_rejections_append_only ON stock_invoices.invoice_rejections;
DROP FUNCTION IF EXISTS stock_invoices.invoice_rejections_reject_mutation();
DROP TABLE IF EXISTS stock_invoices.invoice_rejections;

DROP TRIGGER IF EXISTS trg_stock_invoice_line_costs_reject_delete ON stock_invoices.invoice_line_costs;
DROP TRIGGER IF EXISTS trg_stock_invoices_reject_delete ON stock_invoices.invoices;
DROP FUNCTION IF EXISTS stock_invoices.invoices_reject_delete();

DROP TRIGGER IF EXISTS trg_stock_invoices_generate_invoice_no ON stock_invoices.invoices;
DROP FUNCTION IF EXISTS stock_invoices.invoices_generate_invoice_no();
DROP TABLE IF EXISTS stock_invoices.invoice_no_counters;

CREATE SEQUENCE IF NOT EXISTS stock_invoices.invoice_no_seq;
ALTER TABLE stock_invoices.invoices
    ALTER COLUMN invoice_no SET DEFAULT ('INV-' || lpad(nextval('stock_invoices.invoice_no_seq')::text, 6, '0'));

ALTER TABLE stock_invoices.invoices DROP COLUMN IF EXISTS grand_total;
ALTER TABLE stock_invoices.invoices DROP COLUMN IF EXISTS card_fee_amount;
ALTER TABLE stock_invoices.invoices DROP COLUMN IF EXISTS credit_days;
ALTER TABLE stock_invoices.invoices DROP COLUMN IF EXISTS customer_phone;
`);
  }
}
