import { EntityManager } from 'typeorm';

export interface FifoAllocation {
  lotId: string;
  quantity: number;
}

// Thin wrapper around inventory.allocate_fifo_lots(item_id, warehouse_id,
// quantity) -- splits a requested quantity across as many lots as needed,
// oldest received_date first, returning rows whose quantities sum to
// exactly what was requested. Ported from inventory_sys's own
// common/fifo-allocation.ts (merge step 4b, BorrowingService's only
// current consumer here) -- the Postgres function itself lives in the
// shared database, callable identically from either app.
//
// Raises (RAISE EXCEPTION, no SQLSTATE -> P0001) if the combined available
// quantity across every lot still isn't enough. Deliberately NOT caught
// here -- this runs inside the caller's own transaction and must
// propagate so that transaction rolls back; each caller wraps its own
// top-level call in rethrowDbError to turn the raised message into a
// clean 400 (see db-error.util.ts's own RAISE_EXCEPTION handling).
export async function allocateFifoLots(
  manager: EntityManager,
  itemId: string,
  warehouseId: string,
  quantity: number,
): Promise<FifoAllocation[]> {
  const rows: { lot_id: string; quantity: string }[] = await manager.query(
    'SELECT * FROM inventory.allocate_fifo_lots($1, $2, $3)',
    [itemId, warehouseId, quantity],
  );

  return rows.map((row) => ({
    lotId: row.lot_id,
    quantity: Number(row.quantity),
  }));
}
