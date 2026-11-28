import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PermissionsService } from '../auth/permissions.service';

// claude_prompt.txt (v153 -- Table-Aware Attendance Storage Authorization &
// Concurrent Idempotency Test, Part B): every known attendance-category
// Storage Key reference, discovered by the task's own required full-repo
// search (see PROGRESS_LOG.md's own v153 report §2 for the exact grep
// results):
//   - hr.clock_attendance.selfie_storage_key      (owner: user_id)
//   - hr.device_scans.photo_storage_key           (owner: user_id -- column
//     not yet applied to the live database; see hasDeviceScansPhotoColumn
//     below for how this is handled safely without the pending migration)
//   - hr.work_sessions.check_in_selfie_storage_key / check_out_selfie_storage_key
//     (owner: user_id, plus a work-order-teammate visibility exception --
//     see resolveWorkSessionAccess below)
export type AttendanceSourceTable = 'clock_attendance' | 'device_scans' | 'work_sessions';

interface TableMatch {
  table: AttendanceSourceTable;
  // null = either no row matched this table, or more than one row matched
  // with DIFFERENT owners (ownership could not be resolved for this
  // table -- see the intra-table-ambiguity handling in `resolveReferences`
  // below). Self-access is impossible to grant when this is null; the
  // table's own elevated/delegated permission check is independent of it
  // and still runs normally (mirrors every one of the three real
  // controllers: their own "elevated caller sees every row" branch never
  // checks per-row ownership either).
  ownerId: string | null;
  // hr.work_sessions only -- needed for the work-order-teammate exception.
  workOrderId: string | null;
}

@Injectable()
export class AttendanceStorageAuthorizationService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly permissionsService: PermissionsService,
  ) {}

  // claude_prompt.txt v153 §Part F ("Do not execute the pending migration")
  // + Part C ("support current Attendance workflows without requiring
  // Flutter Camera integration to be deployed"): hr.device_scans.
  // photo_storage_key does not exist on the live database yet (v151
  // created the migration file; it was never run -- confirmed fresh by
  // this round's own live, read-only check, see PROGRESS_LOG.md v153 §9).
  // Querying a column that doesn't exist would throw (Postgres 42703),
  // crashing every attendance-category download, not just device_scans
  // ones -- this check makes "the column isn't live yet" behave as "no
  // device_scans row can possibly reference this key" instead, which is
  // the actually-correct answer until the migration eventually runs.
  // Cached for this service instance's lifetime (the schema does not
  // change during a running process in this application's real deployment
  // model -- a later migration would ship with a service restart, which
  // naturally re-evaluates this on the next process start).
  private deviceScansPhotoColumnExists: boolean | null = null;

  private async hasDeviceScansPhotoColumn(): Promise<boolean> {
    if (this.deviceScansPhotoColumnExists === null) {
      const rows: unknown[] = await this.dataSource.query(
        `SELECT 1 FROM information_schema.columns WHERE table_schema = 'hr' AND table_name = 'device_scans' AND column_name = 'photo_storage_key'`,
      );
      this.deviceScansPhotoColumnExists = rows.length > 0;
    }
    return this.deviceScansPhotoColumnExists;
  }

  private async matchClockAttendance(storageKey: string): Promise<TableMatch | null> {
    const rows: { user_id: string }[] = await this.dataSource.query(
      `SELECT user_id FROM hr.clock_attendance WHERE selfie_storage_key = $1`,
      [storageKey],
    );
    if (rows.length === 0) return null;
    return { table: 'clock_attendance', ownerId: resolveConsistentOwner(rows.map((r) => r.user_id)), workOrderId: null };
  }

  private async matchDeviceScans(storageKey: string): Promise<TableMatch | null> {
    if (!(await this.hasDeviceScansPhotoColumn())) return null;
    const rows: { user_id: string | null }[] = await this.dataSource.query(
      `SELECT user_id FROM hr.device_scans WHERE photo_storage_key = $1`,
      [storageKey],
    );
    if (rows.length === 0) return null;
    return { table: 'device_scans', ownerId: resolveConsistentOwner(rows.map((r) => r.user_id)), workOrderId: null };
  }

  private async matchWorkSessions(storageKey: string): Promise<TableMatch | null> {
    const rows: { user_id: string; work_order_id: string | null }[] = await this.dataSource.query(
      `SELECT user_id, work_order_id FROM hr.work_sessions WHERE check_in_selfie_storage_key = $1 OR check_out_selfie_storage_key = $1`,
      [storageKey],
    );
    if (rows.length === 0) return null;
    // claude_prompt.txt v153 ("Records from different Attendance source
    // tables reference the same key" / "multiple records reference the
    // same key"): within this one table, both owner AND work_order_id must
    // independently be consistent across every matching row to be trusted
    // -- an inconsistent work_order_id is treated the same as an
    // unresolved owner (null), denying the work-order-teammate exception
    // specifically rather than guessing which row's work order is
    // authoritative.
    const workOrderIds = new Set(rows.map((r) => r.work_order_id));
    return {
      table: 'work_sessions',
      ownerId: resolveConsistentOwner(rows.map((r) => r.user_id)),
      workOrderId: workOrderIds.size === 1 ? rows[0].work_order_id : null,
    };
  }

  private async hasPermission(userId: string, code: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    return codes.has(code);
  }

  // claude_prompt.txt v153 Part B.4-7: the actual, existing authorization
  // policy for each source table, derived from its own real controller
  // (never invented -- see PROGRESS_LOG.md v153 §3 for the exact source
  // lines each of these mirrors):
  //   - clock_attendance: owner, OR attendance.update (ClockController.
  //     canSeeAllAttendance) -- no other exception exists on that
  //     controller's own findOne/findAll.
  //   - device_scans: owner, OR device_scans.read (DeviceScansController's
  //     sole guard) -- deliberately no "assigned"-style exception; that
  //     module's own introducing migration states explicitly there is no
  //     self-service/broader tier at all beyond the admin permission.
  //   - work_sessions: owner, OR work_orders.update (WorkSessionController.
  //     canSeeAllSessions), OR the SAME controller's own additional
  //     "assigned to the session's work order" exception
  //     (assignedWorkOrderIds, WorkSessionController.findOne) -- replicated
  //     here via the same hr.work_assignments table that method itself
  //     queries (via WorkAssignmentService elsewhere), as a direct SQL
  //     query here instead: importing WorkAssignmentModule into
  //     StorageModule would be circular (WorkAssignmentModule ->
  //     TeamMemberModule -> StorageModule, confirmed by reading team-
  //     members.module.ts's own import of StorageModule) -- the task's own
  //     "avoid circular module dependencies" instruction. Reading the same
  //     table directly is the same approach PermissionsService/
  //     AppAttendanceService.resolveEmployeeEligibility already use for an
  //     analogous one-off lookup.
  private async authorizeForTable(match: TableMatch, callerUserId: string): Promise<boolean> {
    if (match.ownerId !== null && match.ownerId === callerUserId) return true;
    switch (match.table) {
      case 'clock_attendance':
        return this.hasPermission(callerUserId, 'attendance.update');
      case 'device_scans':
        return this.hasPermission(callerUserId, 'device_scans.read');
      case 'work_sessions': {
        if (await this.hasPermission(callerUserId, 'work_orders.update')) return true;
        if (!match.workOrderId) return false;
        const rows: unknown[] = await this.dataSource.query(
          `SELECT 1 FROM hr.work_assignments WHERE user_id = $1 AND work_order_id = $2 LIMIT 1`,
          [callerUserId, match.workOrderId],
        );
        return rows.length > 0;
      }
    }
  }

  // claude_prompt.txt v153 Part B.2-3,7: resolves every database record
  // that references this exact Storage Key, across all three known
  // Attendance source tables, then determines the source table(s).
  private async resolveReferences(storageKey: string): Promise<TableMatch[]> {
    const matches = await Promise.all([
      this.matchClockAttendance(storageKey),
      this.matchDeviceScans(storageKey),
      this.matchWorkSessions(storageKey),
    ]);
    return matches.filter((m): m is TableMatch => m !== null);
  }

  // claude_prompt.txt v153 Part B: the single entry point StorageController
  // calls for the `attendance` category. Returns a plain boolean -- never a
  // reason code -- specifically so the controller cannot construct a
  // response that distinguishes "no record references this key" from
  // "a record exists but you're not authorized" (task's own "avoid leaking
  // whether another user's Storage Key exists through distinguishable
  // error responses").
  //
  // Ambiguous/exceptional cases, explicitly handled:
  //   - No record references the key -> `resolveReferences` returns [] ->
  //     denied below.
  //   - A record references the key but its owner cannot be resolved
  //     (hr.device_scans.user_id is nullable; ON DELETE SET NULL) ->
  //     `ownerId` is null for that match -- self-access is impossible
  //     (null never equals callerUserId), the table's elevated permission
  //     check runs independently and unaffected, exactly matching that
  //     table's own real controller (ownership-blind for its elevated
  //     branch).
  //   - The same key referenced by records with DIFFERENT owners within
  //     ONE table -- `resolveConsistentOwner` collapses this to `null`
  //     (unresolved), same effect as the point above: self-access denied,
  //     elevated path unaffected. Rationale: a key legitimately belongs to
  //     exactly one person; if a single table's own rows disagree about
  //     who that is, that is a data anomaly, and granting ownership-based
  //     access to whichever caller "happens to match" one of the
  //     conflicting rows would be unsound.
  //   - Multiple DIFFERENT tables reference the same key -- authorization
  //     requires EVERY matched table's own policy to independently
  //     authorize the caller (a logical AND, not an OR across tables).
  //     This is the deterministic, least-privilege policy the task asks
  //     this method to define: it is the direct fix for the v152-reported
  //     gap (an `attendance.update`-only caller downloading a
  //     `device_scans`-only photo) generalized to every possible
  //     combination, and it only has any effect at all in the genuinely
  //     anomalous case where one physical key string is referenced by more
  //     than one of the three tables (astronomically unlikely in practice,
  //     since every key's own uuid segment is randomly generated at
  //     upload time -- but the task explicitly asks this to be handled,
  //     not assumed impossible). In the overwhelmingly common case of
  //     exactly one matching table, this reduces to exactly that table's
  //     own policy, unchanged.
  //   - A record exists but the physical file is missing -- deliberately
  //     NOT this method's concern (task: "keep StorageController focused
  //     on HTTP handling and Storage operations"). Authorization and file
  //     existence are independent questions; StorageController still calls
  //     StorageService.read() afterward exactly as before, and a missing
  //     file still 404s there, unchanged from v151.
  async isAuthorized(storageKey: string, callerUserId: string): Promise<boolean> {
    const matches = await this.resolveReferences(storageKey);
    if (matches.length === 0) return false;

    const distinctResolvedOwners = new Set(matches.map((m) => m.ownerId).filter((id): id is string => id !== null));
    if (distinctResolvedOwners.size > 1) {
      // Cross-table ownership conflict: two different tables agree this
      // key exists but disagree about whose it is. Fail closed
      // unconditionally -- see the method-level comment above.
      return false;
    }

    for (const match of matches) {
      if (!(await this.authorizeForTable(match, callerUserId))) return false;
    }
    return true;
  }
}

// claude_prompt.txt v153: a key is referenced by rows with DIFFERENT owners
// within one table -> ownership cannot be trusted for that table at all,
// treated as unresolved (null) rather than guessing.
function resolveConsistentOwner(ownerIds: (string | null)[]): string | null {
  const distinct = new Set(ownerIds.filter((id): id is string => id !== null));
  return distinct.size === 1 ? [...distinct][0] : null;
}
