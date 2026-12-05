import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 2: return-line condition/remark, the
// damaged-item quarantine lifecycle, and the stock-restoration trigger
// change those require. Additive only -- no existing column, table, or
// row is altered destructively; return_lines.condition defaults to
// 'good' for every historical row, exactly preserving this table's own
// pre-existing behavior (every return before this migration was
// unconditionally credited as if "good").
//
// --- Design decision: item-level deactivation also blocks a "good"
// return credit ---
// Part 2.3 lists four separate things to ensure, and lists "deactivated
// inventory cannot be restored to available stock" as its own bullet,
// separate from the damaged/lost bullet immediately before it. Read
// literally, this is NOT fully satisfied merely by the new
// damaged_items.status = 'deactivated' case (which would make that
// bullet true by construction, redundantly, without this migration
// needing to do anything about it) -- a `good`-condition return of a
// part whose MASTER inventory.items.is_active flag (already existing,
// from 1796183000000-InventoryItemActivationAndReorderPoint, but never
// enforced anywhere in this codebase before this round) is false would,
// without this decision, still be credited back to available stock by
// the unmodified logic below, unchanged from today. This migration's
// replaced returns_on_status_change() therefore also checks
// inventory.items.is_active for the 'good' branch: a good-condition
// return against a now-deactivated part is still approved and still
// recorded with condition = 'good' on its own return_line row (the
// return itself is not rejected -- the returner is still truthfully
// documenting that they gave back a physical item), but no stock_ledger
// credit is posted for it, consistent with "deactivated inventory
// cannot be restored to available stock." This is a deliberate,
// documented choice, not an assumption -- see this feature's own
// implementation report for the full reasoning and the one plausible
// alternative reading that was considered and rejected.
export class ReturnConditionAndDamagedItems1796187000000 implements MigrationInterface {
  name = 'ReturnConditionAndDamagedItems1796187000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- return_lines.condition / remark -----------------------------
    await queryRunner.query(`
      CREATE TYPE inventory.return_line_condition AS ENUM ('good', 'damaged', 'lost');
    `);
    await queryRunner.query(`
      ALTER TABLE inventory.return_lines
        ADD COLUMN condition inventory.return_line_condition NOT NULL DEFAULT 'good',
        ADD COLUMN remark text;
    `);
    await queryRunner.query(`
      ALTER TABLE inventory.return_lines
        ADD CONSTRAINT return_lines_damaged_requires_remark
        CHECK (condition <> 'damaged' OR (remark IS NOT NULL AND length(btrim(remark)) > 0));
    `);

    // --- damaged_items (quarantine) + its status history -------------
    await queryRunner.query(`
      CREATE TYPE inventory.damaged_item_status AS ENUM ('damaged', 'good', 'deactivated');
    `);
    await queryRunner.query(`
      CREATE TABLE inventory.damaged_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        return_line_id uuid NOT NULL UNIQUE REFERENCES inventory.return_lines(id) ON DELETE RESTRICT,
        part_id uuid NOT NULL REFERENCES inventory.items(id) ON DELETE RESTRICT,
        lot_id uuid NOT NULL REFERENCES inventory.lots(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        remark text NOT NULL,
        status inventory.damaged_item_status NOT NULL DEFAULT 'damaged',
        created_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid NOT NULL REFERENCES core.users(id)
      );
      CREATE INDEX idx_inventory_damaged_items_part_id ON inventory.damaged_items(part_id);
      CREATE INDEX idx_inventory_damaged_items_status ON inventory.damaged_items(status);
    `);
    await queryRunner.query(`
      CREATE TABLE inventory.damaged_item_status_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        damaged_item_id uuid NOT NULL REFERENCES inventory.damaged_items(id) ON DELETE CASCADE,
        from_status inventory.damaged_item_status,
        to_status inventory.damaged_item_status NOT NULL,
        changed_by uuid NOT NULL REFERENCES core.users(id),
        changed_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_inventory_damaged_item_status_history_item_id ON inventory.damaged_item_status_history(damaged_item_id);
    `);

    // --- replace returns_on_status_change() --------------------------
    // Same function name/signature/trigger binding as the original
    // (1788538000000-InventoryRedesignRequests) -- CREATE OR REPLACE
    // redefines the body only; the existing
    // trg_returns_on_status_change trigger object is untouched and does
    // not need to be re-created.
    //
    // Built on top of 1788539000000-InventoryReviewColumns's version of
    // this function, NOT the original 1788538000000 one -- that later
    // migration renamed inventory.returns.approved_by/approved_at to
    // reviewed_by/reviewed_at and redefined this same function to use
    // NEW.reviewed_by. Confirmed directly by reading both migration
    // files before writing this one; using NEW.approved_by here (the
    // column name as it existed only in the very first version of this
    // function) would reference a column that no longer exists.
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

            -- Same lot resolution as the original trigger, now also
            -- needed so a damaged_items row (if any) knows which lot it
            -- would be credited back to once resolved to 'good'.
            SELECT sr.lot_id INTO v_credit_lot_id
            FROM inventory.stock_reservations sr
            WHERE sr.source_type = 'requisition' AND sr.source_line_id = v_line.requisition_line_id
            ORDER BY sr.created_at ASC
            LIMIT 1;

            IF v_line.condition = 'good' THEN
              -- claude_prompt.txt (Part 2.3): a deactivated part's
              -- returned stock, even in good physical condition, is not
              -- restored to available stock -- see this migration's own
              -- top comment for the full reasoning. The return itself
              -- still succeeds and the line still records
              -- condition = 'good'; only the ledger credit is withheld.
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
              -- claude_prompt.txt (Part 2.1/2.2): damaged quantities are
              -- never credited here -- they are quarantined instead,
              -- identifiable and traceable, until an authorized user
              -- later marks them 'good' (DamagedItemsService.markGood,
              -- application-level, posts its own stock_ledger credit at
              -- that time) or 'deactivated' (never credited).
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
              -- 'lost': never credited, no further tracking beyond the
              -- return_line's own condition/remark -- "lost" has no
              -- lifecycle to manage (there is no physical item to later
              -- reclassify or deactivate).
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
    // Restore returns_on_status_change() to its exact pre-this-migration
    // body FIRST, before dropping anything the current (replaced) body
    // might reference, so no window exists where a live function
    // references an about-to-be-dropped table/column. This is
    // 1788539000000-InventoryReviewColumns's version (NEW.reviewed_by),
    // not 1788538000000's original (NEW.approved_by) -- that rename
    // happened before this migration's up() ever ran, so it is what
    // down() must restore to.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.returns_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_line record;
        v_policy inventory.return_policy;
        v_requisitioned numeric;
        v_already_returned numeric;
        v_credit_lot_id uuid;
      BEGIN
        IF NEW.status = OLD.status THEN
          RETURN NEW;
        END IF;

        IF NEW.status = 'approved' THEN
          IF now() > OLD.expires_at THEN
            RAISE EXCEPTION 'Cannot approve a return after its 24-hour expiry';
          END IF;

          FOR v_line IN
            SELECT rtl.id, rtl.requisition_line_id, rtl.quantity, rl.part_id, rl.quantity AS requisition_quantity
            FROM inventory.return_lines rtl
            JOIN inventory.requisition_lines rl ON rl.id = rtl.requisition_line_id
            WHERE rtl.return_id = NEW.id
          LOOP
            SELECT return_policy INTO v_policy FROM inventory.items WHERE id = v_line.part_id;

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

            INSERT INTO inventory.stock_ledger (
              part_id, lot_id, movement_type, quantity,
              source_document_type, source_document_id, source_document_line_id, actor
            ) VALUES (
              v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
              'return', NEW.id, v_line.id, NEW.reviewed_by
            );
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);

    await queryRunner.query(`DROP TABLE IF EXISTS inventory.damaged_item_status_history;`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.damaged_items;`);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.damaged_item_status;`);

    await queryRunner.query(`
      ALTER TABLE inventory.return_lines DROP CONSTRAINT IF EXISTS return_lines_damaged_requires_remark;
    `);
    await queryRunner.query(`
      ALTER TABLE inventory.return_lines
        DROP COLUMN IF EXISTS remark,
        DROP COLUMN IF EXISTS condition;
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS inventory.return_line_condition;`);
  }
}
