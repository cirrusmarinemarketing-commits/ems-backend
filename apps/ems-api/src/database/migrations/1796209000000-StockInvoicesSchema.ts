import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Create one new SQL migration file that adds a new
// PostgreSQL schema `stock_invoices`"): the SQL between that task's own
// "BEGIN MIGRATION SQL"/"END MIGRATION SQL" markers, used exactly as
// written -- not reformatted, not split into multiple queryRunner.query()
// calls, not re-derived. Passed to queryRunner.query() as a single
// multi-statement script, the same convention migrations_applied/
// 1788484990000-InitialSchema.ts already uses for executing a whole
// hand-authored SQL file verbatim (`readFileSync` + one `queryRunner.
// query(sql)` call) -- the right precedent here since, like that file,
// this one statement string is meant to run unmodified, including every
// dollar-quoted PL/pgSQL function body's own internal semicolons, which
// only the simple-query protocol a single `query()` call uses can parse
// correctly end-to-end.
//
// Dependency check (done against database/schema_dump_63(with_data).sql,
// the newest schema dump in the repo at the time of writing -- confirmed
// no newer dump exists before relying on it): every object this SQL
// reuses is present, with matching columns:
//   - core.companies, core.users — tables exist (schema dump lines
//     ~6466, ~6831).
//   - core.set_updated_at() — function exists (line ~1956); already the
//     universal `updated_at`-maintenance trigger function for every
//     other timestamped table in this schema.
//   - crm.clients, projects.vessels — tables exist (lines ~6848, ~9190).
//   - inventory.items — table exists (line ~7851).
//   - inventory.sales(created_by, customer_name, vessel_name,
//     customer_tax_id, customer_address, payment_method, note) — table
//     exists (line ~8241) with every column this SQL's own
//     invoices_before_update() trigger inserts into present and
//     type-compatible (payment_method is plain `text` there, matching
//     this SQL's own `NEW.payment_method::text` cast).
//   - inventory.sale_lines(sale_id, part_id, quantity, original_price,
//     sold_price) — table exists (line ~8222) with every column that
//     trigger inserts into present.
//   - sales.discount_type — enum type exists (line ~1619).
//   All nine dependencies confirmed present; none missing.
//
// Not touched, per this task's own explicit instruction: inventory.
// fifo_reserve (already invoked by the existing inventory.sale_lines
// insert trigger that this new schema's draft -> pending_approval
// transition relies on for FIFO stock reservation) is read-only
// inspected, not modified, flagged in the report only.
export class StockInvoicesSchema1796209000000 implements MigrationInterface {
  name = 'StockInvoicesSchema1796209000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
-- =====================================================================
-- Schema: stock_invoices  (ใบแจ้งหนี้ของระบบคลัง)
-- Additive only: creates a new schema; does not alter any existing object.
-- Reuses: core.companies, core.users, core.set_updated_at(), crm.clients,
--         projects.vessels, inventory.items, inventory.sales,
--         inventory.sale_lines, sales.discount_type
-- =====================================================================

CREATE SCHEMA stock_invoices;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
-- draft            : editable, no stock reserved (also the state after a rejection)
-- pending_approval : saved/issued, inventory.sales (pending) created -> stock reserved FIFO
-- approved         : approved -> inventory.sales approved -> stock ledger 'sale' rows posted
-- delivered        : sent to customer
-- cancelled        : only from draft / pending_approval
CREATE TYPE stock_invoices.invoice_status AS ENUM (
    'draft', 'pending_approval', 'approved', 'delivered', 'cancelled'
);

CREATE TYPE stock_invoices.payment_method AS ENUM (
    'cash', 'transfer', 'credit_card'
);

CREATE SEQUENCE stock_invoices.invoice_no_seq;

-- ---------------------------------------------------------------------
-- invoices
-- ---------------------------------------------------------------------
CREATE TABLE stock_invoices.invoices (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_no          text NOT NULL UNIQUE
                        DEFAULT ('INV-' || lpad(nextval('stock_invoices.invoice_no_seq')::text, 6, '0')),
    status              stock_invoices.invoice_status NOT NULL DEFAULT 'draft',

    -- เลือกบริษัท
    company_id          uuid NOT NULL REFERENCES core.companies(id),

    -- กรอกข้อมูลลูกค้า (snapshot; client_id / vessel_id are optional links)
    client_id           uuid REFERENCES crm.clients(id) ON DELETE SET NULL,
    customer_first_name text NOT NULL,
    customer_last_name  text,
    customer_address    text,
    customer_tax_id     text,
    vessel_id           uuid REFERENCES projects.vessels(id) ON DELETE SET NULL,
    vessel_name         text,

    -- ผู้ออกใบแจ้งหนี้ (from session user)
    issued_by           uuid NOT NULL REFERENCES core.users(id),

    -- link to the existing sale document that reserves / cuts stock
    sale_id             uuid UNIQUE REFERENCES inventory.sales(id),

    -- ชำระเงินทันที -> due_at = now(); otherwise the date/time entered
    due_at              timestamptz NOT NULL,
    payment_method      stock_invoices.payment_method NOT NULL,

    -- ส่วนลดรวม (overall discount). When set it takes priority over line discounts.
    discount_type       sales.discount_type,
    discount_value      numeric(14,2),

    -- maintained by trigger from invoice_lines
    lines_subtotal      numeric(14,2) NOT NULL DEFAULT 0,
    lines_discount_total numeric(14,2) NOT NULL DEFAULT 0,

    discount_amount     numeric(14,2) GENERATED ALWAYS AS (
        CASE
            WHEN discount_value IS NULL THEN lines_discount_total
            WHEN discount_type = 'percent' THEN round(lines_subtotal * discount_value / 100, 2)
            ELSE discount_value
        END
    ) STORED,
    net_total           numeric(14,2) GENERATED ALWAYS AS (
        lines_subtotal - CASE
            WHEN discount_value IS NULL THEN lines_discount_total
            WHEN discount_type = 'percent' THEN round(lines_subtotal * discount_value / 100, 2)
            ELSE discount_value
        END
    ) STORED,

    -- approval outcome (approve or reject), mirrors inventory.sales
    reviewed_by         uuid REFERENCES core.users(id),
    reviewed_at         timestamptz,
    delivered_at        timestamptz,

    notes               text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT chk_inv_discount_pair CHECK ((discount_type IS NULL) = (discount_value IS NULL)),
    CONSTRAINT chk_inv_discount_range CHECK (
        discount_value IS NULL OR discount_value >= 0
        AND (discount_type <> 'percent' OR discount_value <= 100)
    ),
    CONSTRAINT chk_inv_net_total_nonneg CHECK (net_total >= 0),
    CONSTRAINT chk_inv_reviewed CHECK (
        status NOT IN ('approved', 'delivered') OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
    ),
    CONSTRAINT chk_inv_sale_link CHECK (
        status NOT IN ('pending_approval', 'approved', 'delivered') OR sale_id IS NOT NULL
    )
);

CREATE INDEX idx_stock_invoices_company ON stock_invoices.invoices (company_id);
CREATE INDEX idx_stock_invoices_client  ON stock_invoices.invoices (client_id);
CREATE INDEX idx_stock_invoices_status  ON stock_invoices.invoices (status);
CREATE INDEX idx_stock_invoices_due     ON stock_invoices.invoices (due_at);

-- ---------------------------------------------------------------------
-- invoice_lines
-- ---------------------------------------------------------------------
CREATE TABLE stock_invoices.invoice_lines (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id      uuid NOT NULL REFERENCES stock_invoices.invoices(id) ON DELETE CASCADE,
    line_no         integer NOT NULL,
    item_id         uuid NOT NULL REFERENCES inventory.items(id),
    sale_line_id    uuid UNIQUE REFERENCES inventory.sale_lines(id),

    -- snapshots of item data at the time of issuing
    stock_code      text NOT NULL,
    description     text NOT NULL,
    unit_name       text,

    quantity        numeric(12,3) NOT NULL CHECK (quantity > 0),
    original_price  numeric(14,2) NOT NULL CHECK (original_price >= 0),  -- price from item master
    unit_price      numeric(14,2) NOT NULL CHECK (unit_price >= 0),      -- editable selling price

    -- ส่วนลดรายการ (ignored when the invoice has an overall discount)
    discount_type   sales.discount_type,
    discount_value  numeric(14,2),

    line_gross      numeric(14,2) GENERATED ALWAYS AS (round(quantity * unit_price, 2)) STORED,
    line_discount_amount numeric(14,2) GENERATED ALWAYS AS (
        CASE
            WHEN discount_value IS NULL THEN 0
            WHEN discount_type = 'percent' THEN round(round(quantity * unit_price, 2) * discount_value / 100, 2)
            ELSE discount_value
        END
    ) STORED,
    line_net        numeric(14,2) GENERATED ALWAYS AS (
        round(quantity * unit_price, 2) - CASE
            WHEN discount_value IS NULL THEN 0
            WHEN discount_type = 'percent' THEN round(round(quantity * unit_price, 2) * discount_value / 100, 2)
            ELSE discount_value
        END
    ) STORED,

    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),

    UNIQUE (invoice_id, line_no),
    CONSTRAINT chk_invl_discount_pair CHECK ((discount_type IS NULL) = (discount_value IS NULL)),
    CONSTRAINT chk_invl_discount_range CHECK (
        discount_value IS NULL OR discount_value >= 0
        AND (discount_type <> 'percent' OR discount_value <= 100)
    ),
    CONSTRAINT chk_invl_net_nonneg CHECK (line_net >= 0)
);

CREATE INDEX idx_stock_invoice_lines_invoice ON stock_invoices.invoice_lines (invoice_id);
CREATE INDEX idx_stock_invoice_lines_item    ON stock_invoices.invoice_lines (item_id);

-- ---------------------------------------------------------------------
-- payments  (deposit / installments: no fixed schedule, one row per receipt)
-- Append-only. A correction is a new row with reverses_payment_id.
-- ---------------------------------------------------------------------
CREATE TABLE stock_invoices.payments (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id          uuid NOT NULL REFERENCES stock_invoices.invoices(id) ON DELETE RESTRICT,

    -- amount applied against the invoice net_total (negative only for a reversal)
    amount              numeric(14,2) NOT NULL,
    method              stock_invoices.payment_method NOT NULL,

    -- credit-card surcharge is per receipt: 3% of the amount paid by card
    card_surcharge_rate numeric(5,2) NOT NULL DEFAULT 3.00 CHECK (card_surcharge_rate >= 0),
    card_surcharge      numeric(14,2) GENERATED ALWAYS AS (
        CASE WHEN method = 'credit_card' THEN round(amount * card_surcharge_rate / 100, 2) ELSE 0 END
    ) STORED,
    amount_received     numeric(14,2) GENERATED ALWAYS AS (
        amount + CASE WHEN method = 'credit_card' THEN round(amount * card_surcharge_rate / 100, 2) ELSE 0 END
    ) STORED,

    paid_at             timestamptz NOT NULL DEFAULT now(),
    reference           text,
    note                text,
    reverses_payment_id uuid REFERENCES stock_invoices.payments(id) ON DELETE RESTRICT,
    received_by         uuid NOT NULL REFERENCES core.users(id),
    created_at          timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT chk_pay_amount_nonzero CHECK (amount <> 0),
    CONSTRAINT chk_pay_sign CHECK ((reverses_payment_id IS NULL) = (amount > 0)),
    CONSTRAINT chk_pay_no_self_reverse CHECK (reverses_payment_id IS DISTINCT FROM id)
);

CREATE INDEX idx_stock_invoice_payments_invoice ON stock_invoices.payments (invoice_id);

-- ---------------------------------------------------------------------
-- View: balance and payment status (derived, nothing stored)
-- ---------------------------------------------------------------------
CREATE VIEW stock_invoices.v_invoice_balances AS
SELECT
    i.id AS invoice_id,
    i.invoice_no,
    i.status,
    i.net_total,
    COALESCE(p.paid_amount, 0)           AS paid_amount,
    i.net_total - COALESCE(p.paid_amount, 0) AS balance,
    COALESCE(p.card_surcharge_total, 0)  AS card_surcharge_total,
    COALESCE(p.payment_count, 0)         AS payment_count,
    CASE
        WHEN i.status NOT IN ('approved', 'delivered')            THEN NULL
        WHEN COALESCE(p.paid_amount, 0) >= i.net_total            THEN 'paid'
        WHEN i.due_at < now()                                     THEN 'overdue'
        WHEN COALESCE(p.paid_amount, 0) > 0                       THEN 'partially_paid'
        ELSE 'unpaid'
    END AS payment_status
FROM stock_invoices.invoices i
LEFT JOIN (
    SELECT invoice_id,
           sum(amount)                          AS paid_amount,
           sum(card_surcharge)                  AS card_surcharge_total,
           count(*) FILTER (WHERE amount > 0)   AS payment_count
    FROM stock_invoices.payments
    GROUP BY invoice_id
) p ON p.invoice_id = i.id;

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------

-- updated_at (existing helper)
CREATE TRIGGER trg_stock_invoices_set_updated_at BEFORE UPDATE ON stock_invoices.invoices
    FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();
CREATE TRIGGER trg_stock_invoice_lines_set_updated_at BEFORE UPDATE ON stock_invoices.invoice_lines
    FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- Lines may only be written while the invoice is a draft.
-- (sale_line_id is excluded from the column list so linking after submit is allowed.)
CREATE FUNCTION stock_invoices.invoice_lines_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_status stock_invoices.invoice_status;
BEGIN
    SELECT status INTO v_status FROM stock_invoices.invoices
    WHERE id = COALESCE(NEW.invoice_id, OLD.invoice_id);
    IF v_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Invoice lines can only be changed while the invoice is a draft (status: %)', v_status;
    END IF;
    RETURN COALESCE(NEW, OLD);
END $$;

CREATE TRIGGER trg_stock_invoice_lines_guard
    BEFORE INSERT OR DELETE OR UPDATE OF invoice_id, line_no, item_id, stock_code, description,
        unit_name, quantity, original_price, unit_price, discount_type, discount_value
    ON stock_invoices.invoice_lines
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.invoice_lines_guard();

-- Keep invoice totals in step with the lines
CREATE FUNCTION stock_invoices.recompute_invoice_totals(p_id uuid) RETURNS void
LANGUAGE sql AS $$
    UPDATE stock_invoices.invoices i
    SET lines_subtotal       = COALESCE(s.gross, 0),
        lines_discount_total = COALESCE(s.disc, 0)
    FROM (SELECT sum(line_gross) AS gross, sum(line_discount_amount) AS disc
          FROM stock_invoices.invoice_lines WHERE invoice_id = p_id) s
    WHERE i.id = p_id;
$$;

CREATE FUNCTION stock_invoices.invoice_lines_after_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM stock_invoices.recompute_invoice_totals(OLD.invoice_id);
        RETURN OLD;
    END IF;
    PERFORM stock_invoices.recompute_invoice_totals(NEW.invoice_id);
    IF TG_OP = 'UPDATE' AND NEW.invoice_id IS DISTINCT FROM OLD.invoice_id THEN
        PERFORM stock_invoices.recompute_invoice_totals(OLD.invoice_id);
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_stock_invoice_lines_recompute
    AFTER INSERT OR DELETE OR UPDATE OF invoice_id, quantity, unit_price, discount_type, discount_value
    ON stock_invoices.invoice_lines
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.invoice_lines_after_change();

-- Status transitions + content lock + release/approve the linked inventory.sales
CREATE FUNCTION stock_invoices.invoices_before_update() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_sale_id uuid;
    v_line    record;
    v_sl_id   uuid;
BEGIN
    -- content is frozen once the invoice has left draft
    IF OLD.status <> 'draft' AND NEW.status = OLD.status AND
       ROW(NEW.company_id, NEW.client_id, NEW.customer_first_name, NEW.customer_last_name,
           NEW.customer_address, NEW.customer_tax_id, NEW.vessel_id, NEW.vessel_name,
           NEW.due_at, NEW.payment_method, NEW.discount_type, NEW.discount_value)
       IS DISTINCT FROM
       ROW(OLD.company_id, OLD.client_id, OLD.customer_first_name, OLD.customer_last_name,
           OLD.customer_address, OLD.customer_tax_id, OLD.vessel_id, OLD.vessel_name,
           OLD.due_at, OLD.payment_method, OLD.discount_type, OLD.discount_value) THEN
        RAISE EXCEPTION 'Invoice % cannot be edited in status %', OLD.invoice_no, OLD.status;
    END IF;

    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;

    IF NOT ((OLD.status, NEW.status) IN (
        ('draft', 'pending_approval'), ('draft', 'cancelled'),
        ('pending_approval', 'approved'), ('pending_approval', 'draft'), ('pending_approval', 'cancelled'),
        ('approved', 'delivered'))) THEN
        RAISE EXCEPTION 'Invalid invoice status change: % -> %', OLD.status, NEW.status;
    END IF;

    IF NEW.status = 'pending_approval' AND
       NOT EXISTS (SELECT 1 FROM stock_invoices.invoice_lines WHERE invoice_id = NEW.id) THEN
        RAISE EXCEPTION 'Invoice % has no lines', OLD.invoice_no;
    END IF;

    -- draft -> pending_approval: create the inventory.sales + sale_lines.
    -- The existing sale_lines trigger reserves stock FIFO and raises
    -- "Insufficient available stock" when there is not enough (the whole submit fails).
    IF NEW.status = 'pending_approval' THEN
        INSERT INTO inventory.sales (created_by, customer_name, vessel_name, customer_tax_id,
                                     customer_address, payment_method, note)
        VALUES (NEW.issued_by,
                trim(NEW.customer_first_name || ' ' || COALESCE(NEW.customer_last_name, '')),
                NEW.vessel_name, NEW.customer_tax_id, NEW.customer_address,
                NEW.payment_method::text, 'Invoice ' || NEW.invoice_no)
        RETURNING id INTO v_sale_id;

        FOR v_line IN SELECT * FROM stock_invoices.invoice_lines WHERE invoice_id = NEW.id ORDER BY line_no LOOP
            INSERT INTO inventory.sale_lines (sale_id, part_id, quantity, original_price, sold_price)
            VALUES (v_sale_id, v_line.item_id, v_line.quantity, v_line.original_price, v_line.unit_price)
            RETURNING id INTO v_sl_id;
            UPDATE stock_invoices.invoice_lines SET sale_line_id = v_sl_id WHERE id = v_line.id;
        END LOOP;
        NEW.sale_id := v_sale_id;
        -- a new review round: forget the previous reviewer
        NEW.reviewed_by := NULL;
        NEW.reviewed_at := NULL;
    END IF;

    -- approved: let the existing inventory.sales trigger post the stock ledger
    IF NEW.status = 'approved' THEN
        IF NEW.reviewed_by IS NULL THEN
            RAISE EXCEPTION 'reviewed_by is required to approve invoice %', OLD.invoice_no;
        END IF;
        NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());
        UPDATE inventory.sales
        SET status = 'approved', reviewed_by = NEW.reviewed_by, reviewed_at = NEW.reviewed_at
        WHERE id = OLD.sale_id;
    END IF;

    -- rejected (back to draft) or cancelled while pending: release the reservation
    IF OLD.status = 'pending_approval' AND NEW.status IN ('draft', 'cancelled') THEN
        UPDATE inventory.sales
        SET status = 'rejected', reviewed_by = NEW.reviewed_by, reviewed_at = now()
        WHERE id = OLD.sale_id;
        UPDATE stock_invoices.invoice_lines SET sale_line_id = NULL WHERE invoice_id = OLD.id;
        NEW.sale_id := NULL;
        IF NEW.status = 'draft' THEN
            NEW.reviewed_at := now();
        END IF;
    END IF;

    IF NEW.status = 'delivered' THEN
        NEW.delivered_at := COALESCE(NEW.delivered_at, now());
    END IF;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_stock_invoices_before_update
    BEFORE UPDATE ON stock_invoices.invoices
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.invoices_before_update();

-- Payments: append-only, only on approved/delivered invoices, never over-pay / over-reverse
CREATE FUNCTION stock_invoices.payments_before_insert() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_status stock_invoices.invoice_status;
    v_net    numeric(14,2);
    v_paid   numeric(14,2);
    v_orig   record;
BEGIN
    SELECT status, net_total INTO v_status, v_net
    FROM stock_invoices.invoices WHERE id = NEW.invoice_id FOR UPDATE;

    IF v_status NOT IN ('approved', 'delivered') THEN
        RAISE EXCEPTION 'Payments can only be recorded on approved invoices (status: %)', v_status;
    END IF;

    IF NEW.reverses_payment_id IS NOT NULL THEN
        SELECT invoice_id, amount INTO v_orig FROM stock_invoices.payments WHERE id = NEW.reverses_payment_id;
        IF v_orig.invoice_id IS DISTINCT FROM NEW.invoice_id THEN
            RAISE EXCEPTION 'A reversal must reference a payment on the same invoice';
        END IF;
    END IF;

    SELECT COALESCE(sum(amount), 0) INTO v_paid FROM stock_invoices.payments WHERE invoice_id = NEW.invoice_id;
    IF v_paid + NEW.amount > v_net THEN
        RAISE EXCEPTION 'Payment exceeds the invoice balance (balance %, payment %)', v_net - v_paid, NEW.amount;
    END IF;
    IF v_paid + NEW.amount < 0 THEN
        RAISE EXCEPTION 'Reversal exceeds the amount paid';
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_stock_invoice_payments_before_insert
    BEFORE INSERT ON stock_invoices.payments
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.payments_before_insert();

CREATE FUNCTION stock_invoices.payments_reject_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Payments are append-only; record a reversal instead';
END $$;

CREATE TRIGGER trg_stock_invoice_payments_append_only
    BEFORE UPDATE OR DELETE ON stock_invoices.payments
    FOR EACH ROW EXECUTE FUNCTION stock_invoices.payments_reject_mutation();
`);
  }

  // claude_prompt.txt's own explicit instruction for this file: "create
  // the matching down file that drops schema stock_invoices CASCADE and
  // nothing else." This repo's migrations never use a separate down
  // FILE though (confirmed across every migration in both migrations/
  // and migrations_applied/) -- down() is always a method in the same
  // file as up(), exactly like migrations_applied/1788484990000-
  // InitialSchema.ts's own down() (which this file's up() already takes
  // its "run one big verbatim SQL script" precedent from). Followed that
  // convention here: one down() method, one statement, matching
  // InitialSchema's own `DROP SCHEMA IF EXISTS ... CASCADE` style.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP SCHEMA IF EXISTS stock_invoices CASCADE;`);
  }
}
