import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';

// [Complete the merged people page] core.user_roles/core.notifications/
// core.notification_preferences rows the deleted person THEMSELVES is the
// subject of (their own role grants, their own notifications, their own
// preferences row) -- excluded from the "history" check, per the task's own
// wording ("the user's own ... rows (these are deleted with the user)").
// Deliberately narrower than "the whole table": the SAME tables'
// assigned_by/created_by columns (this person acting on someone ELSE's row)
// are NOT excluded -- those stay ordinary history, exactly like every other
// created_by column elsewhere (see v33's own finding: "any employee who
// ever created any record anywhere also blocks their own deletion").
export const OWN_ROW_EXCLUSIONS: ReadonlyArray<{ schema: string; table: string; column: string }> = [
  { schema: 'core', table: 'user_roles', column: 'user_id' },
  { schema: 'core', table: 'notifications', column: 'user_id' },
  { schema: 'core', table: 'notification_preferences', column: 'user_id' },
];

// [Complete the merged people page, claude_prompt.txt] Hard-deletes a
// core.users row (within the caller's own transaction) only when it has no
// "history" -- discovered at RUNTIME from pg_constraint (every FK whose
// target is core.users), not a hard-coded table list, so a table added
// later stays covered automatically. Originally TeamMemberService.remove's
// own inline logic (v34); extracted here so UserAccessService.
// removeLoginOnlyUser can call the identical check for a non-employee row
// instead of duplicating it, per this task's explicit instruction. The
// caller is responsible for its own self-delete check and target-existence/
// kind lookup (404 semantics differ between the two callers) BEFORE calling
// this -- this function assumes `id` is already known to be a real,
// eligible-to-delete core.users row.
export async function deleteUserWithNoHistory(manager: EntityManager, id: string): Promise<void> {
  const fkRows: { table_schema: string; table_name: string; column_name: string }[] = await manager.query(`
    SELECT DISTINCT
      ns.nspname  AS table_schema,
      cl.relname  AS table_name,
      att.attname AS column_name
    FROM pg_constraint con
    JOIN pg_class cl       ON cl.oid = con.conrelid
    JOIN pg_namespace ns   ON ns.oid = cl.relnamespace
    JOIN unnest(con.conkey) AS k(attnum) ON true
    JOIN pg_attribute att  ON att.attrelid = con.conrelid AND att.attnum = k.attnum
    JOIN pg_class fcl      ON fcl.oid = con.confrelid
    JOIN pg_namespace fns  ON fns.oid = fcl.relnamespace
    WHERE con.contype = 'f'
      AND fns.nspname = 'core'
      AND fcl.relname = 'users'
  `);

  for (const fk of fkRows) {
    const isOwnRowException = OWN_ROW_EXCLUSIONS.some(
      (ex) => ex.schema === fk.table_schema && ex.table === fk.table_name && ex.column === fk.column_name,
    );
    if (isOwnRowException) continue;

    const rows: { count: number }[] = await manager.query(
      `SELECT count(*)::int AS count FROM "${fk.table_schema}"."${fk.table_name}" WHERE "${fk.column_name}" = $1`,
      [id],
    );
    if (rows[0].count > 0) {
      throw new ConflictException(
        `This person has history (${fk.table_schema}.${fk.table_name}.${fk.column_name}) and cannot be deleted -- set them to inactive instead`,
      );
    }
  }

  for (const ex of OWN_ROW_EXCLUSIONS) {
    await manager.query(`DELETE FROM "${ex.schema}"."${ex.table}" WHERE "${ex.column}" = $1`, [id]);
  }

  await manager.query(`DELETE FROM core.users WHERE id = $1`, [id]);
}
