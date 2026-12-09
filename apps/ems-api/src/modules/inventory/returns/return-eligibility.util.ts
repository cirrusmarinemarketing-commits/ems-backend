import { EntityManager } from 'typeorm';

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"), Section 5 ("API and Data Presentation"): the derived
// quantities every relevant Return/Requisition endpoint must expose, in
// one place so ReturnsService and RequisitionsService never compute these
// from two slightly different queries. Mirrors exactly the same
// actual-issued/approved/pending basis the database trigger
// (inventory.returns_on_status_change, 1796195000000-ReturnWorkflowPhase2)
// uses to validate -- this is read-only exposure of that same arithmetic,
// not a second, independent business rule.
export type ReturnPolicyValue = 'none' | 'full' | 'partial' | 'container_only';
export type PhysicalReturnStatus = 'not_returned' | 'partially_returned' | 'fully_returned';

export interface ReturnEligibility {
  requisitionLineId: string;
  returnPolicy: ReturnPolicyValue;
  actualIssuedQuantity: string;
  approvedReturnedQuantity: string;
  pendingReturnQuantity: string;
  returnableQuantity: string;
  physicalReturnStatus: PhysicalReturnStatus;
}

export interface IssueLotAllocation {
  sourceIssueLedgerId: string;
  lotId: string;
  issuedQuantity: string;
  allocatedQuantity: string;
  remainingAllocatableQuantity: string;
  // claude_prompt.txt ("Issue 5 -- Requisition Line Unit Cost Snapshot,
  // Phase 2: Implementation"): the exact Lot cost
  // inventory.requisitions_on_status_change() snapshotted at the moment
  // this specific issue row was created -- NULL for any issue row that
  // predates 1796198000000-RequisitionIssueCostSnapshot (never
  // backfilled, per Approved Business Decision 7).
  costPerUnitSnapshot: string | null;
}

// excludeReturnId: when computing eligibility as part of approving (or
// re-validating) one specific Return, that Return's own pending lines
// must not count as "pending reservation by another Return" against
// itself -- same exclusion the approval trigger's own v_pending_other
// applies. Omit when there is no "self" to exclude (e.g. read-only API
// exposure, or validating a brand-new Return that does not exist yet).
export async function computeReturnEligibility(
  manager: EntityManager,
  requisitionLineId: string,
  excludeReturnId?: string | null,
): Promise<ReturnEligibility> {
  const [{ part_id }] = await manager.query(
    `SELECT part_id FROM inventory.requisition_lines WHERE id = $1`,
    [requisitionLineId],
  );
  const [{ return_policy }] = await manager.query(
    `SELECT return_policy FROM inventory.items WHERE id = $1`,
    [part_id],
  );
  const [{ issued }] = await manager.query(
    `SELECT COALESCE(SUM(-quantity), 0)::text AS issued FROM inventory.stock_ledger
     WHERE source_document_type = 'requisition' AND movement_type = 'requisition'
       AND source_document_line_id = $1`,
    [requisitionLineId],
  );
  const [{ approved }] = await manager.query(
    `SELECT COALESCE(SUM(rtl.quantity), 0)::text AS approved
     FROM inventory.return_lines rtl JOIN inventory.returns rt ON rt.id = rtl.return_id
     WHERE rtl.requisition_line_id = $1 AND rt.status = 'approved'`,
    [requisitionLineId],
  );
  const [{ pending }] = await manager.query(
    `SELECT COALESCE(SUM(rtl.quantity), 0)::text AS pending
     FROM inventory.return_lines rtl JOIN inventory.returns rt ON rt.id = rtl.return_id
     WHERE rtl.requisition_line_id = $1 AND rt.status = 'pending' AND rt.expires_at > now()
       AND rt.id IS DISTINCT FROM $2`,
    [requisitionLineId, excludeReturnId ?? null],
  );

  const actualIssuedQuantity = Number(issued);
  const approvedReturnedQuantity = Number(approved);
  const pendingReturnQuantity = Number(pending);
  const returnableQuantity = Math.max(0, actualIssuedQuantity - approvedReturnedQuantity - pendingReturnQuantity);

  let physicalReturnStatus: PhysicalReturnStatus;
  if (approvedReturnedQuantity <= 0) {
    physicalReturnStatus = 'not_returned';
  } else if (approvedReturnedQuantity >= actualIssuedQuantity) {
    physicalReturnStatus = 'fully_returned';
  } else {
    physicalReturnStatus = 'partially_returned';
  }

  return {
    requisitionLineId,
    returnPolicy: return_policy,
    actualIssuedQuantity: issued,
    approvedReturnedQuantity: approved,
    pendingReturnQuantity: pending,
    returnableQuantity: returnableQuantity.toFixed(3),
    physicalReturnStatus,
  };
}

// Original issue Lot allocations for a source Requisition Line, and how
// much of each original issue row's quantity remains allocatable to a
// future Return's own automatic FIFO allocation (Section 5: "Original
// issue Lot allocations and their remaining allocatable quantities where
// relevant"). remainingAllocatableQuantity mirrors exactly the same
// per-ledger-row "lot_remaining" the approval trigger computes.
export async function getIssueLotAllocations(
  manager: EntityManager,
  requisitionLineId: string,
): Promise<IssueLotAllocation[]> {
  const rows = await manager.query(
    `
    SELECT sl.id AS "sourceIssueLedgerId", sl.lot_id AS "lotId",
           (-sl.quantity)::text AS "issuedQuantity",
           COALESCE(a.allocated, 0)::text AS "allocatedQuantity",
           ((-sl.quantity) - COALESCE(a.allocated, 0))::text AS "remainingAllocatableQuantity",
           sl.cost_per_unit_snapshot::text AS "costPerUnitSnapshot"
    FROM inventory.stock_ledger sl
    LEFT JOIN (
      SELECT source_issue_ledger_id, SUM(quantity) AS allocated
      FROM inventory.return_line_lot_allocations
      GROUP BY source_issue_ledger_id
    ) a ON a.source_issue_ledger_id = sl.id
    WHERE sl.source_document_type = 'requisition' AND sl.movement_type = 'requisition'
      AND sl.source_document_line_id = $1
    ORDER BY sl.created_at ASC, sl.id ASC
    `,
    [requisitionLineId],
  );
  return rows;
}

export interface ReturnAllocationCost {
  costPerUnitSnapshot: string | null;
  reversedCost: string | null;
}

// claude_prompt.txt ("Issue 5 -- Requisition Line Unit Cost Snapshot,
// Phase 2: Implementation"), Section 3 ("Return Cost Calculation"): for
// each of a Return Line's stored automatic Lot allocations, recovers the
// original issue cost through the existing relationship
// `return_line_lot_allocations.source_issue_ledger_id` already provides
// (built in the Phase 2 Return Workflow round) and computes
// `reversed_cost = cost_per_unit_snapshot * returned_quantity` per
// allocation -- never averaged across allocations, never substituted
// with the current Lot cost or items.unit_price (neither is read
// anywhere in this function). A NULL snapshot (a legacy issue row that
// predates 1796198000000, or any issue not yet re-run through the new
// trigger) stays NULL all the way through -- reversedCost is also NULL
// in that case, representing "unknown," never a fabricated 0 or a
// substituted current value (Approved Business Decision 7).
export async function computeReturnAllocationCosts(
  manager: EntityManager,
  allocations: { id: string; sourceIssueLedgerId: string; quantity: string }[],
): Promise<Map<string, ReturnAllocationCost>> {
  const result = new Map<string, ReturnAllocationCost>();
  if (allocations.length === 0) return result;

  const ledgerIds = Array.from(new Set(allocations.map((a) => a.sourceIssueLedgerId)));
  const rows: { id: string; cost_per_unit_snapshot: string | null }[] = await manager.query(
    `SELECT id, cost_per_unit_snapshot FROM inventory.stock_ledger WHERE id = ANY($1::uuid[])`,
    [ledgerIds],
  );
  const costByLedgerId = new Map(rows.map((r) => [r.id, r.cost_per_unit_snapshot]));

  for (const allocation of allocations) {
    const costPerUnitSnapshot = costByLedgerId.get(allocation.sourceIssueLedgerId) ?? null;
    const reversedCost = costPerUnitSnapshot != null
      ? (Number(costPerUnitSnapshot) * Number(allocation.quantity)).toFixed(2)
      : null;
    result.set(allocation.id, { costPerUnitSnapshot, reversedCost });
  }

  return result;
}
