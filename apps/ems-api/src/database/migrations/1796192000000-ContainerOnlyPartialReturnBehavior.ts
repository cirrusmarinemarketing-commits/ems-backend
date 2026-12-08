import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("Implement Container-Only Return Policy Changes"):
// a later business decision overrides 1796191000000-ContainerOnlyReturnTrigger's
// "full outstanding quantity, in one request" rule for `container_only`.
// Layered on top of that migration (same "fresh CREATE OR REPLACE
// FUNCTION, new migration" convention this function has used for every
// prior change -- see 1796189000000-AutomaticWithholdingRemark's own top
// comment for the full precedent chain) -- not an edit to any earlier
// migration file. 'full', 'partial', and 'none' are untouched -- their
// own arms of both IF/ELSIF chains below are byte-for-byte identical to
// 1796191000000's version.
//
// --- Quantity-validation rule, replaced ---
// Old: reject unless `v_already_returned > 0 OR v_line.quantity <>
// v_line.requisition_quantity` (equivalently: must be a first-ever
// attempt, and must exactly equal the issued quantity).
// New business rule (claude_prompt.txt §1): partial return is allowed;
// the submitted quantity must not exceed the issued quantity (`>` issued
// is rejected, `<=` issued is accepted, including a partial amount);
// "zero and negative" is still rejected, but by the column's own
// pre-existing `return_lines.quantity > 0` CHECK constraint (confirmed
// in 1788538000000-InventoryRedesignRequests) -- enforced at line
// INSERT, before this trigger (which only runs on the Return header's
// own approval) ever runs, so no duplicate check is added here; "a
// second Return Request for the same issued requisition line must be
// rejected" / "multiple return rounds are not allowed" is still
// `v_already_returned > 0` -- unchanged in meaning, just no longer
// paired with the dropped exact-equality requirement.
//
// --- Stock-side-effect, replaced ---
// Old: `IF v_policy = 'container_only' THEN NULL;` -- skipped every
// stock effect unconditionally, for any condition.
// New business rule (claude_prompt.txt §2 + §4): "create exactly ONE
// Stock Ledger entry for the actual returned quantity" with no
// condition caveat, while "do not create damaged_items records for
// container_only, regardless of condition" is carried forward verbatim
// from the prior round. Read together, this is the same "policy, not
// condition, controls the stock side-effect" principle as before --
// now flipped from "always skip" to "always credit, never quarantine."
// The new container_only arm therefore reuses the exact is_active-gated
// credit/withhold block the 'good' arm already has (same INSERT shape,
// same auto-withholding-remark mechanism for a deactivated part) --
// unconditionally, regardless of what v_line.condition actually is --
// and never reaches the damaged_items INSERT in the 'damaged' arm
// below it, for any condition. This posts exactly one stock_ledger row
// (movement_type = 'return', quantity = the real, unmodified
// v_line.quantity -- never the issued quantity) per approved
// container_only return; there is no 'consumption' value in
// inventory.ledger_movement_type at all (confirmed against
// 1788537000000-InventoryRedesignStockLedger -- only 'receipt',
// 'requisition', 'return', 'sale' exist), so a second, consumption-side
// ledger entry for the unreturned remainder is not merely unwritten by
// this function, it is schema-impossible to write by accident.
//
// --- Why no new column or constraint was introduced ---
// claude_prompt.txt §7.4 asks whether the schema can represent the
// actual returned quantity separately from the settled obligation.
// It can, without any schema change: `return_lines.quantity` already
// stores the real, unmodified returned amount (20 of 25, in the task's
// own example) -- never rewritten to the issued amount, satisfying §3's
// "do not falsely change the actual returned quantity." "Settled" is a
// derived fact, not new state to persist: once `v_already_returned > 0`
// is true for a requisition line (i.e., at least one approved return
// line already references it), this function's own existing guard
// already refuses every subsequent return attempt against that line,
// for container_only, exactly as it already did for 'full' -- so "has
// this line's container obligation been settled" is always equivalent
// to "does at least one approved inventory.return_lines row reference
// it," which the dashboard query (ContainerOnlyPartialReturnBehavior's
// sibling change in dashboard.service.ts, same round) reads directly
// off the existing return_lines/returns join it already had, via one
// added CASE expression -- no migration needed for that half of the
// change either. §7.5 asked about existing constraints that could
// prevent or incorrectly allow a second return: none exist beyond this
// function's own `v_already_returned > 0` check -- there is no UNIQUE
// constraint on return_lines(requisition_line_id), confirmed by
// grepping every migration, so nothing at the schema layer enforces
// this on its own; this function remains the sole enforcement point,
// unchanged in that respect from before this round.
export class ContainerOnlyPartialReturnBehavior1796192000000 implements MigrationInterface {
  name = 'ContainerOnlyPartialReturnBehavior1796192000000';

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
              IF v_already_returned > 0 THEN
                RAISE EXCEPTION 'This part''s container return obligation has already been settled by a prior approved return';
              ELSIF v_line.quantity > v_line.requisition_quantity THEN
                RAISE EXCEPTION 'Container return quantity cannot exceed the issued quantity';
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
              -- claude_prompt.txt ("Implement Container-Only Return
              -- Policy Changes") §2/§4: always post the stock credit
              -- (is_active-gated, same mechanism as 'good'), regardless
              -- of submitted condition, and never create a
              -- damaged_items record, regardless of condition.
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
    // Restores exactly 1796191000000's version of this function -- one
    // layer back, not all the way to the original -- same "unwind one
    // layer" convention every prior migration touching this function has
    // already used. After this down() alone, a container_only item would
    // revert to the "full outstanding quantity, in one request, zero
    // stock effect" behavior -- a correctness regression for any
    // container_only return approved under this migration's behavior,
    // not a clean rollback; reverting this feature fully is intentionally
    // a manual, separate decision, consistent with every prior migration
    // in this chain.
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
}
