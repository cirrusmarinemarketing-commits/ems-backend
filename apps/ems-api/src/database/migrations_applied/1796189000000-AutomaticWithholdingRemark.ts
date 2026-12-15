import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v232-R1 -- Automatic Stock-Credit Remark + Final
// Backend Review"), Part 1: when a return line is condition = 'good'
// but its part is deactivated (is_active = false), the stock credit is
// withheld (see 1796187000000-ReturnConditionAndDamagedItems's own top
// comment) -- but nothing recorded WHY. This migration makes
// returns_on_status_change() append a clearly-marked automatic
// explanation to that same return line's own `remark` column.
//
// --- Why a new migration, not an edit to 1796187000000 ---
// 1796187000000 has never been executed against any database this
// session, which could argue for editing it in place (the precedent
// 1796183000000-InventoryItemActivationAndReorderPoint's own v231-R1
// fix set, for a structural DDL defect in a down() method). But the
// more directly analogous precedent -- "a later round adds new business
// logic to this SAME trigger function" -- already happened once before,
// in 1788539000000-InventoryReviewColumns, which added the
// reviewed_by/reviewed_at rename's consequences to
// returns_on_status_change() via a FRESH CREATE OR REPLACE FUNCTION in
// its own new migration, not by editing 1788538000000 (the migration
// that originally created the function) in place. That is the shape of
// problem this migration faces, not the v231-R1 one. Separately,
// 1796187000000 already shipped as a described, reported deliverable
// in this feature's own Phase 2 implementation report (prepended to
// progress_log_v2.md) -- editing that migration now would make an
// already-delivered report's description of it go stale, with no way
// to correct it without violating this round's own "do not overwrite
// the previous Phase 1 or Phase 2 implementation reports." Both reasons
// point the same direction: layer this on top, exactly how
// 1796187000000 itself already layered on top of 1788539000000.
//
// --- Why return_lines.remark, not a new column ---
// "Inspect existing remark fields and audit mechanisms. Reuse an
// existing suitable field if possible." return_lines.remark already
// exists (added by 1796187000000, currently used for the damaged-
// condition case) and is nullable for every other condition, including
// 'good' -- there is no constraint anywhere that would prevent writing
// to it for a 'good' line. No new schema field was needed, so none was
// added.
//
// --- Message format ---
// A fixed marker string, `[AUTO-WITHHELD]`, prefixes the automatic
// message and is also what duplicate-prevention checks for (see below)
// -- never translated or reworded, so it stays a stable, greppable
// anchor independent of the human-readable text around it.
// `'[AUTO-WITHHELD] Stock credit withheld at approval: part <uuid> is
// deactivated (is_active = false). No stock_ledger credit was posted
// for this return line.'`
//
// --- Preserving the original remark / preventing duplicates ---
// If the line already has a user-entered remark, the automatic message
// is appended after a blank line (`E'\n\n'`), never overwriting it. If
// the remark is null or blank, the automatic message becomes the whole
// remark. Before appending, the function checks whether the marker is
// already present in the current remark (`position(marker in remark)`)
// and skips the UPDATE entirely if so -- idempotent by construction.
// This exact trigger invocation is, in practice, structurally limited
// to firing at most once per return line (a return can only transition
// pending -> approved once; `trg_returns_on_status_change` only fires
// `WHEN (NEW.status IS DISTINCT FROM OLD.status)`; and
// `block_mutation_of_approved_header`/`block_mutation_of_approved_return_line`
// prevent any further mutation once approved), but the duplicate check
// is still written as a real guard, not a no-op, as defense in depth --
// matching this task's own explicit "prevent duplicate automatic
// messages on retries" requirement regardless of how unlikely a retry
// is under the current API surface.
//
// --- Why the nested UPDATE on return_lines is not blocked by
// block_mutation_of_approved_return_line ---
// That trigger (BEFORE UPDATE/DELETE on return_lines) reads
// `inventory.returns.status` for this row's own return_id and raises if
// it is already 'approved'. This function runs INSIDE
// trg_returns_on_status_change, itself a BEFORE UPDATE trigger on
// inventory.returns -- by Postgres's own standard BEFORE-trigger
// semantics, the physical `returns` row has NOT yet been updated to
// 'approved' at the point this function's body executes (only the
// NEW/OLD pseudo-records reflect the pending change; the heap row
// itself still reads the OLD, pre-transition value until the trigger
// returns and the UPDATE actually applies). A nested SELECT against
// `inventory.returns` from within this same BEFORE trigger therefore
// still sees 'pending', not 'approved', so
// block_mutation_of_approved_return_line's own guard does not fire for
// this UPDATE. This is standard, well-documented Postgres trigger
// behavior, not a loophole -- the same reasoning the original Round 1
// design already relies on implicitly (this function reads
// inventory.items/inventory.stock_reservations mid-transition without
// any special-casing either).
//
// --- DamagedItemsService.markGood() ---
// Reviewed for the same consistency this task's Part 1 item 7 asks for.
// No change was needed there: markGood() already rejects the action
// outright (BadRequestException, errorCode DAMAGED_ITEM_PART_INACTIVE)
// when the part is inactive, and persists nothing in that case -- there
// is no silently-withheld, persisted state in that path requiring an
// explanatory remark, unlike this trigger's 'good' branch, which
// silently skips a credit while still letting the approval succeed.
// markGood()'s already-synchronous, descriptive error message serves
// the equivalent explanatory purpose for its own, differently-shaped
// case.
export class AutomaticWithholdingRemark1796189000000 implements MigrationInterface {
  name = 'AutomaticWithholdingRemark1796189000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.returns_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_line record;
        v_policy inventory.return_policy;
        v_is_active boolean;
        v_requisitioned numeric;
        v_already_returned numeric;
        v_credit_lot_id uuid;
        v_damaged_item_id uuid;
        v_auto_marker text := '[AUTO-WITHHELD]';
        v_auto_message text;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a return after its 24-hour expiry';
          END IF;

          FOR v_line IN
            SELECT rtl.id, rtl.requisition_line_id, rtl.quantity, rtl.condition, rtl.remark,
                   rl.part_id, rl.quantity AS requisition_quantity
            FROM inventory.return_lines rtl
            JOIN inventory.requisition_lines rl ON rl.id = rtl.requisition_line_id
            WHERE rtl.return_id = NEW.id
          LOOP
            SELECT return_policy, is_active INTO v_policy, v_is_active
            FROM inventory.items WHERE id = v_line.part_id;

            SELECT COALESCE(SUM(rtl2.quantity), 0) INTO v_already_returned
            FROM inventory.return_lines rtl2
            JOIN inventory.returns rt2 ON rt2.id = rtl2.return_id
            WHERE rtl2.requisition_line_id = v_line.requisition_line_id
              AND rt2.status = 'approved' AND rtl2.id <> v_line.id;

            IF v_policy = 'none' THEN
              RAISE EXCEPTION 'This part''s return policy does not allow returns';
            ELSIF v_policy = 'full' THEN
              IF v_already_returned > 0 OR v_line.quantity <> v_line.requisition_quantity THEN
                RAISE EXCEPTION 'This part must be returned in full, in one request';
              END IF;
            ELSE
              IF v_already_returned + v_line.quantity > v_line.requisition_quantity THEN
                RAISE EXCEPTION 'Returned quantity would exceed the quantity originally issued';
              END IF;
            END IF;

            SELECT sr.lot_id INTO v_credit_lot_id
            FROM inventory.stock_reservations sr
            WHERE sr.source_type = 'requisition' AND sr.source_line_id = v_line.requisition_line_id
            ORDER BY sr.created_at ASC
            LIMIT 1;

            IF v_line.condition = 'good' THEN
              IF v_is_active THEN
                INSERT INTO inventory.stock_ledger (
                  part_id, lot_id, movement_type, quantity,
                  source_document_type, source_document_id, source_document_line_id, actor
                ) VALUES (
                  v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
                  'return', NEW.id, v_line.id, NEW.reviewed_by
                );
              ELSE
                -- claude_prompt.txt ("v232-R1"), Part 1: record WHY the
                -- credit was withheld, on this same line's own remark --
                -- preserving any existing user-entered text, and never
                -- appending a second copy of this marker if one is
                -- already present (see this migration's own top comment
                -- for the full reasoning on both points).
                -- Explicit ::text cast on the uuid operand -- the ||
                -- concatenation operator only resolves against an
                -- IMPLICIT cast to text, and uuid to text is an
                -- ASSIGNMENT cast in Postgres's own catalog, not an
                -- implicit one, so concatenating a bare uuid directly
                -- would fail to resolve to an operator at all. No
                -- existing migration in this codebase concatenates a
                -- uuid with || (confirmed by search before writing
                -- this), so there was no precedent to lean on either
                -- way -- cast explicitly rather than assume.
                v_auto_message := v_auto_marker || ' Stock credit withheld at approval: part ' || v_line.part_id::text ||
                  ' is deactivated (is_active = false). No stock_ledger credit was posted for this return line.';

                IF v_line.remark IS NULL OR position(v_auto_marker IN v_line.remark) = 0 THEN
                  UPDATE inventory.return_lines
                  SET remark = CASE
                    WHEN v_line.remark IS NULL OR btrim(v_line.remark) = '' THEN v_auto_message
                    ELSE v_line.remark || E'\n\n' || v_auto_message
                  END
                  WHERE id = v_line.id;
                END IF;
              END IF;
            ELSIF v_line.condition = 'damaged' THEN
              INSERT INTO inventory.damaged_items (
                return_line_id, part_id, lot_id, quantity, remark, status, created_by
              ) VALUES (
                v_line.id, v_line.part_id, v_credit_lot_id, v_line.quantity, v_line.remark, 'damaged', NEW.reviewed_by
              )
              RETURNING id INTO v_damaged_item_id;

              INSERT INTO inventory.damaged_item_status_history (
                damaged_item_id, from_status, to_status, changed_by
              ) VALUES (
                v_damaged_item_id, NULL, 'damaged', NEW.reviewed_by
              );
            ELSE
              NULL;
            END IF;
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restores exactly 1796187000000's version of this function -- one
    // layer back, not all the way to the original -- same "unwind one
    // layer" convention 1796187000000 itself already used relative to
    // 1788539000000.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.returns_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_line record;
        v_policy inventory.return_policy;
        v_is_active boolean;
        v_requisitioned numeric;
        v_already_returned numeric;
        v_credit_lot_id uuid;
        v_damaged_item_id uuid;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a return after its 24-hour expiry';
          END IF;

          FOR v_line IN
            SELECT rtl.id, rtl.requisition_line_id, rtl.quantity, rtl.condition, rtl.remark,
                   rl.part_id, rl.quantity AS requisition_quantity
            FROM inventory.return_lines rtl
            JOIN inventory.requisition_lines rl ON rl.id = rtl.requisition_line_id
            WHERE rtl.return_id = NEW.id
          LOOP
            SELECT return_policy, is_active INTO v_policy, v_is_active
            FROM inventory.items WHERE id = v_line.part_id;

            SELECT COALESCE(SUM(rtl2.quantity), 0) INTO v_already_returned
            FROM inventory.return_lines rtl2
            JOIN inventory.returns rt2 ON rt2.id = rtl2.return_id
            WHERE rtl2.requisition_line_id = v_line.requisition_line_id
              AND rt2.status = 'approved' AND rtl2.id <> v_line.id;

            IF v_policy = 'none' THEN
              RAISE EXCEPTION 'This part''s return policy does not allow returns';
            ELSIF v_policy = 'full' THEN
              IF v_already_returned > 0 OR v_line.quantity <> v_line.requisition_quantity THEN
                RAISE EXCEPTION 'This part must be returned in full, in one request';
              END IF;
            ELSE
              IF v_already_returned + v_line.quantity > v_line.requisition_quantity THEN
                RAISE EXCEPTION 'Returned quantity would exceed the quantity originally issued';
              END IF;
            END IF;

            SELECT sr.lot_id INTO v_credit_lot_id
            FROM inventory.stock_reservations sr
            WHERE sr.source_type = 'requisition' AND sr.source_line_id = v_line.requisition_line_id
            ORDER BY sr.created_at ASC
            LIMIT 1;

            IF v_line.condition = 'good' THEN
              IF v_is_active THEN
                INSERT INTO inventory.stock_ledger (
                  part_id, lot_id, movement_type, quantity,
                  source_document_type, source_document_id, source_document_line_id, actor
                ) VALUES (
                  v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
                  'return', NEW.id, v_line.id, NEW.reviewed_by
                );
              END IF;
            ELSIF v_line.condition = 'damaged' THEN
              INSERT INTO inventory.damaged_items (
                return_line_id, part_id, lot_id, quantity, remark, status, created_by
              ) VALUES (
                v_line.id, v_line.part_id, v_credit_lot_id, v_line.quantity, v_line.remark, 'damaged', NEW.reviewed_by
              )
              RETURNING id INTO v_damaged_item_id;

              INSERT INTO inventory.damaged_item_status_history (
                damaged_item_id, from_status, to_status, changed_by
              ) VALUES (
                v_damaged_item_id, NULL, 'damaged', NEW.reviewed_by
              );
            ELSE
              NULL;
            END IF;
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
  }
}
