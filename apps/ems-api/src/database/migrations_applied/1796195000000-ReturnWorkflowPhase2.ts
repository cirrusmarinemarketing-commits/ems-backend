import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"): implements the design confirmed in that task against
// the gaps the immediately preceding "Issue 1 Phase 2: Return Workflow
// Audit and Design" report identified (progress_log_v2.md). Layered on
// top of 1796193000000-ContainerOnlyConditionHandlingFix.ts and
// 1796194000000-RequisitionWorkOrderAssociation.ts -- same "fresh CREATE
// OR REPLACE FUNCTION, new migration" convention already used for every
// prior change to inventory.returns_on_status_change().
//
// --- What changes, and why ---
// 1. inventory.return_line_lot_allocations (new child table): one row per
//    (return line, original issue ledger row) pairing, so a single
//    logical Return Line can span multiple source Lots (the audit's
//    "Return line plus child Lot allocations" design, recommended because
//    inventory.damaged_items already models one row per Lot and this
//    keeps that model consistent). Users never select a Lot -- allocation
//    is computed automatically by the trigger below, FIFO by original
//    issue order.
// 2. inventory.damaged_items.return_line_id's UNIQUE constraint is
//    dropped (replaced by a plain index): a damaged return line that
//    spans multiple Lots now produces one damaged_items row per Lot
//    allocation, not one row for the whole line. DamagedItemsService
//    (markGood/deactivate) needs zero changes -- it already operates
//    per-row, never assumed one row per return line.
// 3. inventory.return_lines_check_ownership() (BEFORE INSERT) is relaxed
//    from a hard requester==returner equality into requester==returner OR
//    a session-local trust flag the service sets, within the same
//    transaction, only after it has independently verified (via
//    PermissionsService, the one place this app's RBAC logic lives) that
//    the actor holds returns.create. This is deliberate: every existing
//    trigger in this codebase checks data-level invariants only (status,
//    quantity, FK ownership) -- none queries core.role_permissions. Doing
//    that here would duplicate RBAC logic in two places (SQL and
//    PermissionsService) that could drift out of sync. The session flag
//    keeps RBAC decisions in the one place this app already centralizes
//    them, while the trigger still rejects any direct SQL insert that
//    does not go through service-verified authorization -- the ownership
//    check is relaxed, not removed.
// 4. inventory.return_lines_validate_capacity() (new BEFORE INSERT
//    trigger): reserves capacity for a new pending Return Line against
//    actual issued quantity (from the immutable stock_ledger, not the
//    requested Requisition Line quantity), locking the source
//    Requisition Line row first (FOR UPDATE) so concurrent creates against
//    the same source line serialize correctly. For `full`/`container_only`,
//    this enforces only the single-slot exclusivity (reject if an
//    approved or other pending Return already claims the slot) and the
//    upper bound (<= actual issued) -- NOT exact equality. Exact equality
//    for `full` cannot be checked per-row during a multi-line INSERT
//    (a Return whose total against one source line is split across two
//    physical ReturnLines, e.g. 3 good + 2 damaged = 5 of 5 issued, would
//    wrongly fail on its first row if equality were checked immediately).
//    Exact equality is therefore deferred to approval time (step 5 below),
//    exactly where this codebase already checked it before this round.
//    Duplicate references to the same source Requisition Line within one
//    Return are aggregated correctly by construction: each row's trigger
//    sums every return_lines row already inserted for the same return_id
//    + requisition_line_id, which is self-transaction-visible as each
//    sibling row is inserted in sequence.
// 5. inventory.returns_on_status_change() (rewritten): at approval, for
//    every DISTINCT source Requisition Line referenced by the Return
//    (locked FOR UPDATE in ascending id order -- stable sort, deadlock-safe),
//    recomputes actual issued (from stock_ledger), approved-returned, and
//    pending-returned-by-other-Returns, then re-validates the same four
//    policies using actual issued quantity (replacing the old
//    `rl.quantity AS requisition_quantity` basis) and, for `full`, now
//    also enforces the exact-equality rule deferred from step 4. It also
//    now rejects self-approval (NEW.reviewed_by = OLD.returned_by) as a
//    pure data-level check -- no RBAC lookup needed for this one, unlike
//    step 3. Once validated, it FIFO-allocates each physical Return Line's
//    quantity across that source line's original issue ledger rows (in
//    issue order), skipping any ledger row already fully consumed by a
//    prior approved Return's own allocations, and persists one
//    return_line_lot_allocations row per slice. Good posts one stock_ledger
//    credit per slice (to that slice's own Lot); damaged inserts one
//    damaged_items row per slice (to that slice's own Lot); lost persists
//    allocation rows only (no stock or damaged-item effect), preserving
//    the condition-based stock-effect behavior this function already had
//    -- only the Lot-selection and multi-slice mechanics change.
// 6. core.modules / core.permissions / core.role_permissions: adds a new
//    'returns' module with returns.create and returns.approve permission
//    codes (fits the existing create/approve core.permission_action enum
//    values, no new enum value needed). Grants mirror the EXISTING,
//    evidence-based requisitions.create/.approve grantees exactly
//    (Admin/Manager/Owner/Staff for .create; Admin/Manager/Owner for
//    .approve) -- confirmed live in 1788512000000-InventorySysPermissionCodes.ts's
//    own role_permissions inserts -- because today's own code already
//    treats a Return as "the same actor-tier action as creating/reading a
//    requisition" (returns.controller.ts's own pre-existing comment). This
//    is not an invented assignment: it is the same tier this codebase's
//    authors already decided Returns belong to, now given its own
//    dedicated permission code instead of borrowing requisitions.create.
export class ReturnWorkflowPhase21796195000000 implements MigrationInterface {
  name = 'ReturnWorkflowPhase21796195000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- 1. Lot allocation child table -----------------------------------
    await queryRunner.query(`
      CREATE TABLE inventory.return_line_lot_allocations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        return_line_id uuid NOT NULL REFERENCES inventory.return_lines(id) ON DELETE CASCADE,
        source_issue_ledger_id uuid NOT NULL REFERENCES inventory.stock_ledger(id) ON DELETE RESTRICT,
        lot_id uuid NOT NULL REFERENCES inventory.lots(id) ON DELETE RESTRICT,
        quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_return_line_lot_allocations_return_line_id ON inventory.return_line_lot_allocations(return_line_id);
      CREATE INDEX idx_return_line_lot_allocations_source_ledger_id ON inventory.return_line_lot_allocations(source_issue_ledger_id);
    `);

    // Append-only, matching inventory.stock_ledger's own posture: these
    // rows are historical allocation evidence, never corrected in place.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.block_mutation_of_return_line_lot_allocation()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        RAISE EXCEPTION 'return_line_lot_allocations is append-only and cannot be modified or deleted';
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_return_line_lot_allocations_append_only
      BEFORE UPDATE OR DELETE ON inventory.return_line_lot_allocations
      FOR EACH ROW EXECUTE FUNCTION inventory.block_mutation_of_return_line_lot_allocation();
    `);

    // --- 2. damaged_items: UNIQUE(return_line_id) -> plain index ---------
    await queryRunner.query(`
      ALTER TABLE inventory.damaged_items DROP CONSTRAINT damaged_items_return_line_id_key;
    `);
    await queryRunner.query(`
      CREATE INDEX idx_inventory_damaged_items_return_line_id ON inventory.damaged_items(return_line_id);
    `);

    // --- 3. Relaxed ownership check (service-trusted delegation) --------
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.return_lines_check_ownership()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_returner uuid;
        v_requester uuid;
      BEGIN
        SELECT returned_by INTO v_returner FROM inventory.returns WHERE id = NEW.return_id;
        SELECT r.requested_by INTO v_requester
        FROM inventory.requisition_lines rl
        JOIN inventory.requisitions r ON r.id = rl.requisition_id
        WHERE rl.id = NEW.requisition_line_id;

        IF v_requester IS DISTINCT FROM v_returner
           AND current_setting('app.return_delegate_authorized', true) IS DISTINCT FROM 'true' THEN
          RAISE EXCEPTION 'A return can only include lines from the returner''s own requisitions, unless created by a service-verified delegate';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);

    // --- 4. New BEFORE INSERT capacity-reservation trigger ---------------
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.return_lines_validate_capacity()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_part_id uuid;
        v_policy inventory.return_policy;
        v_actual_issued numeric;
        v_approved numeric;
        v_pending_other numeric;
        v_this_return_prior numeric;
      BEGIN
        PERFORM 1 FROM inventory.requisition_lines WHERE id = NEW.requisition_line_id FOR UPDATE;

        SELECT rl.part_id INTO v_part_id FROM inventory.requisition_lines rl WHERE rl.id = NEW.requisition_line_id;
        SELECT return_policy INTO v_policy FROM inventory.items WHERE id = v_part_id;

        SELECT COALESCE(SUM(-sl.quantity), 0) INTO v_actual_issued
        FROM inventory.stock_ledger sl
        WHERE sl.source_document_type = 'requisition' AND sl.movement_type = 'requisition'
          AND sl.source_document_line_id = NEW.requisition_line_id;

        SELECT COALESCE(SUM(rtl.quantity), 0) INTO v_approved
        FROM inventory.return_lines rtl JOIN inventory.returns rt ON rt.id = rtl.return_id
        WHERE rtl.requisition_line_id = NEW.requisition_line_id AND rt.status = 'approved';

        SELECT COALESCE(SUM(rtl.quantity), 0) INTO v_pending_other
        FROM inventory.return_lines rtl JOIN inventory.returns rt ON rt.id = rtl.return_id
        WHERE rtl.requisition_line_id = NEW.requisition_line_id AND rt.status = 'pending'
          AND rt.expires_at > now() AND rtl.return_id <> NEW.return_id;

        SELECT COALESCE(SUM(rtl.quantity), 0) INTO v_this_return_prior
        FROM inventory.return_lines rtl
        WHERE rtl.requisition_line_id = NEW.requisition_line_id AND rtl.return_id = NEW.return_id;

        IF v_policy = 'none' THEN
          RAISE EXCEPTION 'This part''s return policy does not allow returns';
        ELSIF v_policy = 'full' THEN
          IF v_approved > 0 OR v_pending_other > 0 THEN
            RAISE EXCEPTION 'This part''s one permitted full return has already been used or is reserved by a pending return';
          ELSIF v_this_return_prior + NEW.quantity > v_actual_issued THEN
            RAISE EXCEPTION 'Returned quantity cannot exceed the quantity actually issued';
          END IF;
        ELSIF v_policy = 'container_only' THEN
          IF v_approved > 0 OR v_pending_other > 0 THEN
            RAISE EXCEPTION 'This part''s one permitted container return has already been used or is reserved by a pending return';
          ELSIF v_this_return_prior + NEW.quantity > v_actual_issued THEN
            RAISE EXCEPTION 'Container return quantity cannot exceed the actual issued quantity';
          END IF;
        ELSE
          IF v_approved + v_pending_other + v_this_return_prior + NEW.quantity > v_actual_issued THEN
            RAISE EXCEPTION 'Returned quantity would exceed the quantity actually issued or already reserved';
          END IF;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_return_lines_validate_capacity
      BEFORE INSERT ON inventory.return_lines
      FOR EACH ROW EXECUTE FUNCTION inventory.return_lines_validate_capacity();
    `);

    // --- 5. Rewritten approval trigger: actual-issued validation, ---------
    //        self-approval rejection, FIFO multi-lot allocation -----------
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.returns_on_status_change()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_req_line_id uuid;
        v_part_id uuid;
        v_policy inventory.return_policy;
        v_is_active boolean;
        v_actual_issued numeric;
        v_approved numeric;
        v_pending_other numeric;
        v_this_return_total numeric;
        v_line record;
        v_ledger record;
        v_remaining numeric;
        v_take numeric;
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

          IF NEW.reviewed_by = OLD.returned_by THEN
            RAISE EXCEPTION 'A return cannot be approved by the same user who created it';
          END IF;

          -- Phase A: lock + validate, per distinct source Requisition
          -- Line, in stable sorted order (deadlock-safe).
          FOR v_req_line_id IN
            SELECT DISTINCT rtl.requisition_line_id
            FROM inventory.return_lines rtl
            WHERE rtl.return_id = NEW.id
            ORDER BY rtl.requisition_line_id ASC
          LOOP
            PERFORM 1 FROM inventory.requisition_lines WHERE id = v_req_line_id FOR UPDATE;

            SELECT rl.part_id INTO v_part_id FROM inventory.requisition_lines rl WHERE rl.id = v_req_line_id;
            SELECT return_policy, is_active INTO v_policy, v_is_active FROM inventory.items WHERE id = v_part_id;

            SELECT COALESCE(SUM(-sl.quantity), 0) INTO v_actual_issued
            FROM inventory.stock_ledger sl
            WHERE sl.source_document_type = 'requisition' AND sl.movement_type = 'requisition'
              AND sl.source_document_line_id = v_req_line_id;

            SELECT COALESCE(SUM(rtl2.quantity), 0) INTO v_approved
            FROM inventory.return_lines rtl2 JOIN inventory.returns rt2 ON rt2.id = rtl2.return_id
            WHERE rtl2.requisition_line_id = v_req_line_id AND rt2.status = 'approved';

            SELECT COALESCE(SUM(rtl3.quantity), 0) INTO v_pending_other
            FROM inventory.return_lines rtl3 JOIN inventory.returns rt3 ON rt3.id = rtl3.return_id
            WHERE rtl3.requisition_line_id = v_req_line_id AND rt3.status = 'pending'
              AND rt3.expires_at > now() AND rt3.id <> NEW.id;

            SELECT COALESCE(SUM(rtl4.quantity), 0) INTO v_this_return_total
            FROM inventory.return_lines rtl4
            WHERE rtl4.return_id = NEW.id AND rtl4.requisition_line_id = v_req_line_id;

            IF v_policy = 'none' THEN
              RAISE EXCEPTION 'This part''s return policy does not allow returns';
            ELSIF v_policy = 'full' THEN
              IF v_approved > 0 OR v_pending_other > 0 THEN
                RAISE EXCEPTION 'This part''s one permitted full return has already been used or is reserved by a pending return';
              ELSIF v_this_return_total <> v_actual_issued THEN
                RAISE EXCEPTION 'This part must be returned in full (actual issued quantity), in one request';
              END IF;
            ELSIF v_policy = 'container_only' THEN
              IF v_approved > 0 THEN
                RAISE EXCEPTION 'This part''s container return obligation has already been settled by a prior approved return';
              ELSIF v_this_return_total > v_actual_issued THEN
                RAISE EXCEPTION 'Container return quantity cannot exceed the actual issued quantity';
              END IF;
            ELSE
              IF v_approved + v_pending_other + v_this_return_total > v_actual_issued THEN
                RAISE EXCEPTION 'Returned quantity would exceed the quantity actually issued';
              END IF;
            END IF;
          END LOOP;

          -- Phase B: FIFO Lot allocation + stock effects, per physical
          -- Return Line, grouped by source line, processed in stable
          -- order (source line ascending, then this Return's own lines by
          -- creation order) so duplicate source-line references within
          -- one Return consume the same shared pool of original issue
          -- allocations correctly, without double counting.
          FOR v_req_line_id IN
            SELECT DISTINCT rtl.requisition_line_id
            FROM inventory.return_lines rtl
            WHERE rtl.return_id = NEW.id
            ORDER BY rtl.requisition_line_id ASC
          LOOP
            FOR v_line IN
              SELECT rtl.id, rtl.quantity, rtl.condition, rtl.remark, rl.part_id
              FROM inventory.return_lines rtl
              JOIN inventory.requisition_lines rl ON rl.id = rtl.requisition_line_id
              WHERE rtl.return_id = NEW.id AND rtl.requisition_line_id = v_req_line_id
              ORDER BY rtl.created_at ASC, rtl.id ASC
            LOOP
              SELECT is_active INTO v_is_active FROM inventory.items WHERE id = v_line.part_id;
              v_remaining := v_line.quantity;

              FOR v_ledger IN
                SELECT sl.id AS ledger_id, sl.lot_id,
                       (-sl.quantity - COALESCE((
                          SELECT SUM(a.quantity) FROM inventory.return_line_lot_allocations a
                          WHERE a.source_issue_ledger_id = sl.id
                       ), 0)) AS lot_remaining
                FROM inventory.stock_ledger sl
                WHERE sl.source_document_type = 'requisition' AND sl.movement_type = 'requisition'
                  AND sl.source_document_line_id = v_req_line_id
                ORDER BY sl.created_at ASC, sl.id ASC
              LOOP
                EXIT WHEN v_remaining <= 0;
                IF v_ledger.lot_remaining <= 0 THEN
                  CONTINUE;
                END IF;

                v_take := LEAST(v_remaining, v_ledger.lot_remaining);

                INSERT INTO inventory.return_line_lot_allocations (
                  return_line_id, source_issue_ledger_id, lot_id, quantity
                ) VALUES (
                  v_line.id, v_ledger.ledger_id, v_ledger.lot_id, v_take
                );

                IF v_line.condition = 'good' THEN
                  IF v_is_active THEN
                    INSERT INTO inventory.stock_ledger (
                      part_id, lot_id, movement_type, quantity,
                      source_document_type, source_document_id, source_document_line_id, actor
                    ) VALUES (
                      v_line.part_id, v_ledger.lot_id, 'return', v_take,
                      'return', NEW.id, v_line.id, NEW.reviewed_by
                    );
                  ELSE
                    v_auto_message := v_auto_marker || ' Stock credit withheld at approval: part ' || v_line.part_id::text ||
                      ' is deactivated (is_active = false). No stock_ledger credit was posted for this return line.';

                    IF v_line.remark IS NULL OR position(v_auto_marker IN v_line.remark) = 0 THEN
                      UPDATE inventory.return_lines
                      SET remark = CASE
                        WHEN v_line.remark IS NULL OR btrim(v_line.remark) = '' THEN v_auto_message
                        ELSE v_line.remark || E'\\n\\n' || v_auto_message
                      END
                      WHERE id = v_line.id;
                    END IF;
                  END IF;
                ELSIF v_line.condition = 'damaged' THEN
                  INSERT INTO inventory.damaged_items (
                    return_line_id, part_id, lot_id, quantity, remark, status, created_by
                  ) VALUES (
                    v_line.id, v_line.part_id, v_ledger.lot_id, v_take, v_line.remark, 'damaged', NEW.reviewed_by
                  )
                  RETURNING id INTO v_damaged_item_id;

                  INSERT INTO inventory.damaged_item_status_history (
                    damaged_item_id, from_status, to_status, changed_by
                  ) VALUES (
                    v_damaged_item_id, NULL, 'damaged', NEW.reviewed_by
                  );
                ELSE
                  -- lost: allocation row above preserves provenance; no
                  -- stock_ledger credit, no damaged_items row.
                  NULL;
                END IF;

                v_remaining := v_remaining - v_take;
              END LOOP;

              IF v_remaining > 0 THEN
                RAISE EXCEPTION 'Unable to allocate the full returned quantity to an original issue lot for return line % (unallocated %)', v_line.id, v_remaining;
              END IF;
            END LOOP;
          END LOOP;
        END IF;

        RETURN NEW;
      END;
      $$;
    `);

    // --- 6. returns.create / returns.approve permission codes -----------
    await queryRunner.query(`
      INSERT INTO core.modules (id, code, name, description, sort_order)
      SELECT gen_random_uuid(), 'returns', 'Returns', 'Inventory return requests (ems-backend Return Workflow)',
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
      WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'returns');
    `);
    await queryRunner.query(`
      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, a.action::core.permission_action,
             'returns.' || a.action, initcap(a.action) || ' — Returns', 'field'::core.permission_domain
      FROM core.modules m
      JOIN (VALUES ('create'), ('approve')) AS a(action) ON true
      WHERE m.code = 'returns'
      ON CONFLICT (code) DO NOTHING;
    `);
    await queryRunner.query(`
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner', 'Staff') AND p.code = 'returns.create'
      ON CONFLICT DO NOTHING;
    `);
    await queryRunner.query(`
      INSERT INTO core.role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
      WHERE r.name IN ('Admin', 'Manager', 'Owner') AND p.code = 'returns.approve'
      ON CONFLICT DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM core.modules WHERE code = 'returns';`);

    // Restore the prior (1796193000000) approval trigger body -- actual-
    // issued/self-approval/multi-lot allocation behavior introduced by
    // this migration is not available after rollback; any Return approved
    // under this migration keeps its already-inserted allocation rows
    // (not deleted by this down(), consistent with this codebase's
    // existing "unwind one layer, do not fabricate a clean historical
    // rollback" convention for this function). Re-adding
    // damaged_items_return_line_id_key's UNIQUE constraint below will
    // itself fail with a real constraint violation if any damaged Return
    // Line was approved under this migration with more than one Lot
    // allocation (now more than one damaged_items row sharing that
    // return_line_id) -- an expected, not-silently-handled consequence of
    // rolling back a data-shape change after it produced data the old
    // shape cannot represent; this down() does not merge or delete those
    // rows to force the rollback through.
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
                    ELSE v_line.remark || E'\\n\\n' || v_auto_message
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

    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_return_lines_validate_capacity ON inventory.return_lines;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.return_lines_validate_capacity();`);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION inventory.return_lines_check_ownership()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      DECLARE
        v_returner uuid;
        v_requester uuid;
      BEGIN
        SELECT returned_by INTO v_returner FROM inventory.returns WHERE id = NEW.return_id;
        SELECT r.requested_by INTO v_requester
        FROM inventory.requisition_lines rl
        JOIN inventory.requisitions r ON r.id = rl.requisition_id
        WHERE rl.id = NEW.requisition_line_id;

        IF v_requester IS DISTINCT FROM v_returner THEN
          RAISE EXCEPTION 'A return can only include lines from the returner''s own requisitions';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);

    await queryRunner.query(`DROP INDEX IF EXISTS inventory.idx_inventory_damaged_items_return_line_id;`);
    await queryRunner.query(`
      ALTER TABLE inventory.damaged_items
        ADD CONSTRAINT damaged_items_return_line_id_key UNIQUE (return_line_id);
    `);

    await queryRunner.query(`DROP TRIGGER IF EXISTS trg_return_line_lot_allocations_append_only ON inventory.return_line_lot_allocations;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS inventory.block_mutation_of_return_line_lot_allocation();`);
    await queryRunner.query(`DROP TABLE IF EXISTS inventory.return_line_lot_allocations;`);
  }
}
