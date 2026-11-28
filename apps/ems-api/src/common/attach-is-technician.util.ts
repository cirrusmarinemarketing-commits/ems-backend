import { EntityManager } from 'typeorm';

const TECHNICIAN_ROLE_NAME = 'Technician';

// [Adapt ems-backend to the new core.users schema] isTechnician is no
// longer a stored column (is_technician was dropped) -- it's computed:
// true iff the person holds the role literally named "Technician" (decision
// 3). Call this after loading TeamMember/User rows to fill their
// (non-persisted) isTechnician property, the same batch-lookup shape
// attachUserNames (v31) already uses elsewhere in this codebase, rather
// than a per-row query.
export async function attachIsTechnician<T extends { id: string; isTechnician?: boolean }>(
  manager: EntityManager,
  rows: T[],
): Promise<T[]> {
  if (rows.length === 0) return rows;
  const ids = rows.map((r) => r.id);
  const technicianIds: { user_id: string }[] = await manager.query(
    `
    SELECT ur.user_id
    FROM core.user_roles ur
    JOIN core.roles r ON r.id = ur.role_id
    WHERE r.name = $1 AND ur.user_id = ANY($2::uuid[])
    `,
    [TECHNICIAN_ROLE_NAME, ids],
  );
  const technicianIdSet = new Set(technicianIds.map((r) => r.user_id));
  for (const row of rows) {
    row.isTechnician = technicianIdSet.has(row.id);
  }
  return rows;
}
