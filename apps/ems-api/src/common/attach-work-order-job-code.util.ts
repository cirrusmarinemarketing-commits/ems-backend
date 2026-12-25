import { EntityManager } from 'typeorm';

// Adds `jobCode` (operations.work_orders.job_code of the row's workOrderId, or null)
// to each row with one query, for responses that only carry workOrderId.
export async function attachWorkOrderJobCodes<T extends { workOrderId: string | null }>(
  manager: EntityManager,
  rows: T[],
): Promise<(T & { jobCode: string | null })[]> {
  const ids = [...new Set(rows.map((r) => r.workOrderId).filter((id): id is string => !!id))];
  const found: { id: string; job_code: string | null }[] = ids.length
    ? await manager.query(`SELECT id, job_code FROM operations.work_orders WHERE id = ANY($1::uuid[])`, [ids])
    : [];
  const byId = new Map(found.map((w) => [w.id, w.job_code]));
  return rows.map((r) => Object.assign(r, { jobCode: (r.workOrderId && byId.get(r.workOrderId)) ?? null }));
}
