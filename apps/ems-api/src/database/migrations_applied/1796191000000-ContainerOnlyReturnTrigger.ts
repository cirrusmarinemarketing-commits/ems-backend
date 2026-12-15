import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Implementation Task -- Add `container_only`
// Inventory Return Policy"), Section 3.2: updates
// inventory.returns_on_status_change() to explicitly handle the new
// `container_only` policy, added by the immediately preceding migration
// (1796190000000-ContainerOnlyReturnPolicyEnum.ts, already committed by
// the time this one runs, satisfying the ADD-VALUE-then-use ordering
// requirement). Layered on top of 1796189000000-AutomaticWithholdingRemark
// (same "fresh CREATE OR REPLACE FUNCTION, new migration" convention this
// function has used for every prior change -- see that migration's own
// top comment for the full precedent chain) -- not an edit to any earlier
// migration file.
//
// --- Why a new, explicit ELSIF branch, not the existing ELSE catch-all ---
// Before this migration, the quantity-validation IF/ELSIF/ELSE chain had
// exactly three arms: 'none' (reject outright), 'full' (explicit), and a
// catch-all ELSE for everything else -- which, before this round, meant
// only 'partial'. Section 3.2's own explicit instruction: "Do not allow
// `container_only` to fall through an existing catch-all branch intended
// for partial returns." Confirmed directly against the schema dump
// (database/schema_dump_55(with_data)_backup.sql) and the live
// 1796189000000 function body before writing this migration: a 4th enum
// value with no explicit arm would silently inherit the ELSE arm's
// cumulative-partial-return semantics, not fail or get rejected -- adding
// an explicit `ELSIF v_policy = 'container_only'` arm (mirroring 'full''s
// one-request-only shape: reject if anything was already returned, or if
// this request's quantity does not exactly equal the full issued
// quantity) is what this task's Section 2 Rule 2-4 ("must be completed
// entirely in one Return Request... partial or staggered returns are not
// allowed... submitted quantity must equal the full issued quantity")
// requires, and is exactly what closes that gap.
//
// --- Why the stock-side-effect skip is gated on v_policy, not
// v_line.condition ---
// Section 3.2's own "Important implementation requirement": "The policy
// check must control the stock side-effect logic. Do not rely on
// condition = good to prevent stock movement... Even if a submitted line
// has condition = damaged or condition = lost, a container_only return
// must not create quarantine records, credit stock, or create stock
// ledger movements." The new
// `IF v_policy = 'container_only' THEN NULL;` arm is therefore placed
// FIRST in the condition-based IF/ELSIF chain, ahead of the existing
// 'good'/'damaged' checks -- so no condition value can ever reach the
// stock_ledger INSERT or the damaged_items INSERT for this policy,
// regardless of what a caller submits for `condition`. No new
// `return_line_condition` enum value is introduced or required (Section
// 2 Rule 7-8; Section 6) -- the existing 'good'/'damaged'/'lost' values
// remain exactly as they were, simply never reaching their own branches
// for this one policy.
//
// --- Why v_credit_lot_id is still resolved before this check ---
// Left in its existing position (resolved once per line, before the
// condition branch) rather than restructured around the new policy
// check -- it is an unused, harmless SELECT for a container_only line
// (no INSERT reads it in that case), and moving it would be an
// unrequested structural change with no behavioral effect, contrary to
// this task's own "do not expand scope" boundary.
export class ContainerOnlyReturnTrigger1796191000000 implements MigrationInterface {
  name = 'ContainerOnlyReturnTrigger1796191000000';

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
            ELSIF v_policy = 'container_only' THEN
              IF v_already_returned > 0 OR v_line.quantity <> v_line.requisition_quantity THEN
                RAISE EXCEPTION 'This part''s container return obligation must be discharged in full, in one request';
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

            IF v_policy = 'container_only' THEN
              -- Section 3.2's "Important implementation requirement":
              -- the policy, not the submitted condition, controls the
              -- stock side-effect logic -- no stock_ledger credit, no
              -- damaged_items quarantine row, no remark mutation, for
              -- ANY condition value. This arm is checked first, ahead of
              -- v_line.condition, so no condition can reach the branches
              -- below for this policy.
              NULL;
            ELSIF v_line.condition = 'good' THEN
              IF v_is_active THEN
                INSERT INTO inventory.stock_ledger (
                  part_id, lot_id, movement_type, quantity,
                  source_document_type, source_document_id, source_document_line_id, actor
                ) VALUES (
                  v_line.part_id, v_credit_lot_id, 'return', v_line.quantity,
                  'return', NEW.id, v_line.id, NEW.reviewed_by
                );
              ELSE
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
    // Restores exactly 1796189000000's version of this function -- one
    // layer back, not all the way to the original -- same "unwind one
    // layer" convention every prior migration touching this function has
    // already used. Does NOT also revert 1796190000000's enum value
    // (that migration's own down() documents why it cannot) -- after
    // this down() alone, 'container_only' would still exist as a valid
    // enum value but would fall into this restored version's ELSE arm
    // (the exact pre-this-feature partial-return behavior), which is a
    // correctness regression for any item already using it, not a clean
    // rollback. Reverting this feature fully therefore requires
    // reverting 1796190000000 as well, which is intentionally a manual,
    // separate decision (see that migration's own down()).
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
}
