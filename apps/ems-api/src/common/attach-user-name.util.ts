import { EntityManager } from 'typeorm';

// [One user column per person link, pass 2 -- PROGRESS_LOG.md v31] The ten
// text-copy-of-a-name columns this task drops (employee_name,
// technician_name, submitter_name, member_name, trainer_name,
// borrower_name across hr/operations/assets) are replaced by a live read
// through core.users, not a stored column. Call this after loading rows
// whose name field used to come from the dropped column, to fill the same
// (non-persisted) property from each row's own person-link foreign key.
// A null fkValue (several of these FKs are nullable) resolves to null --
// there is no longer a free-text fallback to fall back to; Find 1 (see
// v31) confirmed no live row relies on one today.
// [Include User Nickname in API Responses, claude_prompt.txt] `setNickname`
// is optional and additive only -- every existing call site (4 positional
// args) is unaffected and keeps resolving exactly `name` as before. When a
// caller does pass it, the nickname comes from the same batched query (one
// extra LEFT JOIN to core.user_profiles by the same id set), not a second
// query -- same no-N+1 guarantee this util already gave `name`.
export async function attachUserNames<T>(
  manager: EntityManager,
  rows: T[],
  getFkId: (row: T) => string | null | undefined,
  setName: (row: T, name: string | null) => void,
  setNickname?: (row: T, nickname: string | null) => void,
): Promise<T[]> {
  const ids = [...new Set(rows.map((r) => getFkId(r)).filter((id): id is string => !!id))];
  if (ids.length === 0) {
    for (const row of rows) {
      setName(row, null);
      setNickname?.(row, null);
    }
    return rows;
  }
  const users: { id: string; name: string; nickname: string | null }[] = await manager.query(
    `
    SELECT u.id, u.name, p.nickname
    FROM core.users u
    LEFT JOIN core.user_profiles p ON p.user_id = u.id
    WHERE u.id = ANY($1::uuid[])
    `,
    [ids],
  );
  const byId = new Map(users.map((u) => [u.id, u]));
  for (const row of rows) {
    const id = getFkId(row);
    const match = id ? byId.get(id) : undefined;
    setName(row, match?.name ?? null);
    setNickname?.(row, match?.nickname ?? null);
  }
  return rows;
}
