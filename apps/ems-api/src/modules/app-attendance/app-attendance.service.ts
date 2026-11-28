import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, FindManyOptions, FindOptionsWhere, InsertResult, LessThan, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { DeviceScan } from '../device-scans/entities/device-scan.entity';
import { DeviceScansService } from '../device-scans/device-scans.service';
import { StorageService, StorageCategory } from '../storage/storage.service';
import { SubmitAttendanceEventDto } from './dto/submit-attendance-event.dto';
import { ResolvePendingCheckoutDto } from './dto/resolve-pending-checkout.dto';
import { MyScansQueryOptions, assertValidMyScansQuery } from './dto/query-my-scans.dto';
import { combineDateWithBangkokTime } from '../../common/bangkok-time.util';
import {
  WindowDef,
  computeEarlyLeaveMinutes,
  computeFlagForWorkDate,
  computeLateMinutes,
  computeWorkDate,
  findWindow,
  recomputeGroupCounted,
  timeStringToMinutes,
} from '../device-scans/device-scan-rules';
import { AttendanceWindow } from '../device-scans/entities/attendance-window.entity';

// claude_prompt.txt (v84 -- App Attendance Backend Implementation):
// device-scans.service.ts's own `toWindowDefs` is a module-private
// (non-exported) function in a file this phase must not modify -- this is
// an independent copy of the same, tiny, pure mapping, not a change to
// that file. Any future edit to the real one must be mirrored here by
// hand; there is no shared source to import from without touching the
// protected file.
function toWindowDefs(windows: AttendanceWindow[]): WindowDef[] {
  return windows.map((w) => ({
    code: w.code,
    kind: w.kind,
    fromMinutes: timeStringToMinutes(w.fromTime),
    untilMinutes: timeStringToMinutes(w.untilTime),
    referenceMinutes: w.referenceTime === null ? null : timeStringToMinutes(w.referenceTime),
    graceMinutes: w.graceMinutes ?? 0,
  }));
}

// claude_prompt.txt (v143 -- Backend API Integration: Work Date Filtering
// & Overtime Exposure §Phase 3): replaces v140's own `buildScannedAtWhere`/
// `nextBangkokDateKey` (removed -- `hr.device_scans.scanned_at` is no
// longer what `from`/`to` filter against here). `work_date` is a plain
// `date` column (not `timestamptz`), so no Bangkok-boundary conversion is
// needed at all -- a bare `YYYY-MM-DD` string compares directly. Both
// bounds inclusive, matching this exact codebase's own established
// convention for filtering a plain `date` column
// (`AttendanceRecordService.findAll()`, attendance.service.ts -- `Between`
// for both bounds, `MoreThanOrEqual`/`LessThanOrEqual` for one-sided),
// not a new pattern invented for this file. Example SQL semantics per the
// task: `work_date >= :from AND work_date <= :to`.
function buildWorkDateWhere(
  options?: MyScansQueryOptions,
): { workDate?: ReturnType<typeof Between> | ReturnType<typeof MoreThanOrEqual> | ReturnType<typeof LessThanOrEqual> } {
  if (!options?.from && !options?.to) return {};
  if (options.from && options.to) return { workDate: Between(options.from, options.to) };
  if (options.from) return { workDate: MoreThanOrEqual(options.from) };
  return { workDate: LessThanOrEqual(options.to!) };
}

interface EmployeeEligibility {
  employeeCode: string;
}

export interface SubmitAttendanceEventResult {
  event: DeviceScan;
  // Fresh insertion -> 201; idempotent replay -> 200 (approved API
  // contract, v80 §9 / v82 §3). The service reports which happened so the
  // controller can set the correct status without re-deriving it.
  replay: boolean;
}

// claude_prompt.txt (v111 -- Phase 2 Implementation: Backend Pending
// Checkout Resolution): same `{event, replay}` shape as
// SubmitAttendanceEventResult, for the same reason (201 vs 200) and the
// same controller-facing convention -- every rejection path (no pending
// checkout, workDate mismatch, clientRequestId reused for a different
// workDate, or an already-resolved dedup conflict) is communicated by
// throwing a ConflictException with a distinct errorCode instead, exactly
// like resolveEmployeeEligibility already does for its own rejection
// cases -- this result type only ever describes the two success shapes.
export interface ResolvePendingCheckoutResult {
  event: DeviceScan;
  replay: boolean;
}

// claude_prompt.txt (Phase 1 -- Implement Cross-Source Pending Checkout
// Detection): "relevant counted Check-in information, including its source
// and timestamp" -- `id` and `windowCode` are additionally included since
// the task's own stated purpose for this field is "sufficient information
// for ... the next implementation phase" (checkout resolution), which will
// need to reference this specific row, not just describe it.
export interface PendingCheckoutOriginalInEvent {
  id: string;
  source: 'fingerprint' | 'app';
  scannedAt: Date;
  windowCode: string | null;
}

export interface PendingCheckout {
  workDate: string;
  windowCode: string;
  referenceTime: string | null;
  originalInEvent: PendingCheckoutOriginalInEvent;
}

// claude_prompt.txt (v107 -- Optimize Pending Checkout Query and Validate
// Leave Window Configuration, §3 "Distinguish Detection Failure from No
// Pending Record"): `pendingCheckout: null` alone cannot distinguish
// "detection ran and found nothing pending" from "detection could not run
// at all because the Leave window configuration is ambiguous" -- the
// latter must never be silently reported as if it meant the former.
export type PendingCheckoutCheckStatus = 'ok' | 'invalid_leave_window_configuration';

export interface AppAttendanceStatus {
  serverTime: Date;
  currentWorkDate: string;
  currentWindowCode: string | null;
  latestEvent: DeviceScan | null;
  latestCountedEvent: DeviceScan | null;
  latestEventCounted: boolean | null;
  latestEventNotCountedReason: string | null;
  latestEventFlag: string | null;
  pendingCheckout: PendingCheckout | null;
  pendingCheckoutCheckStatus: PendingCheckoutCheckStatus;
}

@Injectable()
export class AppAttendanceService {
  // claude_prompt.txt (v107 §2): same convention this codebase already
  // uses elsewhere (DeviceReceiverService, JobPartService,
  // AutoCloseSessionsTask, PostgresExceptionFilter) -- `new Logger(X.name)`
  // on a private field, not a bare `console.warn`.
  private readonly logger = new Logger(AppAttendanceService.name);

  constructor(
    @InjectRepository(DeviceScan) private readonly scanRepo: Repository<DeviceScan>,
    private readonly dataSource: DataSource,
    private readonly deviceScansService: DeviceScansService,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
  ) {}

  // claude_prompt.txt (v151 §5.6 -- Photo Requirement Rollout): disabled by
  // default (backward compatible with the current Flutter client, which has
  // no camera capture yet -- see PROGRESS_LOG.md's own v150 Flutter
  // inspection). Same `ConfigService.get<string>(key) === 'true'` convention
  // DeviceReceiverService already uses for its own boolean config flag
  // (device-receiver.service.ts) -- not a new pattern. Enable by setting
  // APP_ATTENDANCE_REQUIRE_PHOTO=true in ems-backend/.env (and restarting
  // the backend) only once the Flutter camera/upload flow has actually
  // shipped -- enabling it earlier would reject every submission from
  // every still-deployed client that cannot supply a photo yet.
  private isPhotoEnforcementEnabled(): boolean {
    return this.configService.get<string>('APP_ATTENDANCE_REQUIRE_PHOTO') === 'true';
  }

  // claude_prompt.txt (v151 §5.2): validates a client-supplied
  // selfieStorageKey against the existing Storage architecture itself
  // (StorageService.parseStorageKey -- the key's own self-describing
  // structure) rather than duplicating path-parsing logic here, per the
  // task's own "avoid duplicating fragile path-parsing logic across
  // controllers and services" instruction. Throws ForbiddenException for an
  // ownership/category mismatch, BadRequestException for a malformed key or
  // one that does not reference an actual uploaded file -- the caller
  // (submitEvent) catches both and defers the failure, per §5.4's
  // idempotency requirement (see submitEvent's own comment).
  private async resolveAttendancePhotoKey(userId: string, selfieStorageKey: string | undefined): Promise<string | null> {
    if (!selfieStorageKey) {
      if (this.isPhotoEnforcementEnabled()) {
        throw new ForbiddenException('A valid attendance photo (selfieStorageKey) is required.', {
          errorCode: 'APP_ATTENDANCE_PHOTO_REQUIRED',
        });
      }
      return null;
    }

    const parsed = this.storageService.parseStorageKey(selfieStorageKey);
    if (!parsed) {
      throw new BadRequestException('selfieStorageKey is not a valid storage key.', {
        errorCode: 'APP_ATTENDANCE_PHOTO_KEY_MALFORMED',
      });
    }
    if (parsed.category !== StorageCategory.ATTENDANCE) {
      throw new ForbiddenException('selfieStorageKey must reference the attendance storage category.', {
        errorCode: 'APP_ATTENDANCE_PHOTO_WRONG_CATEGORY',
      });
    }
    if (parsed.employeeId !== userId) {
      throw new ForbiddenException('selfieStorageKey does not belong to the authenticated employee.', {
        errorCode: 'APP_ATTENDANCE_PHOTO_WRONG_OWNER',
      });
    }
    if (!(await this.storageService.exists(selfieStorageKey))) {
      throw new BadRequestException('selfieStorageKey does not reference an uploaded file.', {
        errorCode: 'APP_ATTENDANCE_PHOTO_NOT_FOUND',
      });
    }
    return selfieStorageKey;
  }

  // claude_prompt.txt (v84): the reverse direction of
  // DeviceScansService.matchUserIdByEmployeeCode (private, code -> user;
  // this is user -> code) -- core.employees has no TypeORM entity anywhere
  // in this codebase (confirmed across every prior round in this series),
  // so this follows that same existing raw-SQL convention. Read-only,
  // never creates a row, never generates a code -- rejects instead,
  // mirroring assignDeviceUserMap's own v74 "reject, don't invent" pattern.
  private async resolveEmployeeEligibility(userId: string): Promise<EmployeeEligibility> {
    const rows: { employee_code: string | null; employment_status: string }[] = await this.dataSource.query(
      `SELECT employee_code, employment_status FROM core.employees WHERE user_id = $1`,
      [userId],
    );

    if (!rows.length) {
      throw new NotFoundException('No Employee record exists for this user.', {
        errorCode: 'APP_ATTENDANCE_EMPLOYEE_NOT_FOUND',
      });
    }

    const { employee_code: employeeCode, employment_status: employmentStatus } = rows[0];

    if (employmentStatus === 'resigned' || employmentStatus === 'terminated') {
      throw new ForbiddenException('Employee is not eligible to submit attendance.', {
        errorCode: 'APP_ATTENDANCE_EMPLOYMENT_NOT_ELIGIBLE',
      });
    }

    if (employeeCode === null) {
      throw new ConflictException('Employee has no assigned device user code.', {
        errorCode: 'APP_ATTENDANCE_EMPLOYEE_CODE_MISSING',
      });
    }

    return { employeeCode };
  }

  private async loadWindowDefs(): Promise<WindowDef[]> {
    const windows = await this.deviceScansService.findAllWindows();
    return toWindowDefs(windows);
  }

  // claude_prompt.txt (v84): transaction sequence per the approved plan --
  // 1-2 (authenticate/authorize, resolve eligibility) happen in the
  // controller and here, before step 3 opens the transaction; 4-6
  // (timestamp, window config, work date) resolve the single INSERT's own
  // column values before that statement runs; 7 (advisory lock) is
  // acquired before the idempotent insert and before any group read; 8-9
  // are the single targeted ON CONFLICT DO NOTHING RETURNING statement and
  // its replay branch; 10-12 reuse the existing DeviceScan rule functions
  // unchanged, exactly mirroring processIncomingScan's own recompute
  // sequence (device-scans.service.ts:303-324) but against this new row;
  // 13 is the transaction's own commit (releases the advisory lock).
  async submitEvent(userId: string, dto: SubmitAttendanceEventDto): Promise<SubmitAttendanceEventResult> {
    const { employeeCode } = await this.resolveEmployeeEligibility(userId);
    const windowDefs = await this.loadWindowDefs();

    // claude_prompt.txt (v151 §5.4 -- Idempotency, critical): photo
    // validation runs here, BEFORE the transaction opens (same "resolve
    // inputs before opening the transaction" convention as
    // resolveEmployeeEligibility/loadWindowDefs above) -- but a validation
    // failure is captured, not thrown immediately. A retry that reuses an
    // already-committed client_request_id must still replay successfully
    // and return the ORIGINAL event (including its original
    // photo_storage_key) even if THIS retry's own selfieStorageKey happens
    // to be missing, stale, or invalid -- the task's own explicit
    // requirement: "must continue to return the original event ... rather
    // than failing because of a subsequent validation condition." Whether
    // this is actually a replay is only known after the INSERT below runs
    // (ON CONFLICT DO NOTHING is the existing, unmodified suppression
    // mechanism) -- so the error is deferred and only actually thrown if
    // the insert turns out to be a genuinely NEW row (see below), which
    // rolls back the whole transaction, discarding that invalid insert.
    let photoValidationError: ForbiddenException | BadRequestException | null = null;
    let validatedPhotoStorageKey: string | null = null;
    try {
      validatedPhotoStorageKey = await this.resolveAttendancePhotoKey(userId, dto.selfieStorageKey);
    } catch (err) {
      if (err instanceof ForbiddenException || err instanceof BadRequestException) {
        photoValidationError = err;
      } else {
        throw err;
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const scanRepo = manager.withRepository(this.scanRepo);

      const scannedAt = new Date();
      const workDate = computeWorkDate(scannedAt, windowDefs);
      const matched = findWindow(windowDefs, scannedAt);

      // Transaction-scoped advisory lock, released automatically on
      // commit/rollback -- acquired before the insert (not after), so a
      // concurrent transaction for the same (user_id, work_date) blocks
      // here until this one commits, rather than both racing to read an
      // incomplete group. Scoped to the whole work_date, not just the
      // matched window, because computeFlagForWorkDate's own query (step
      // 12 below) is day-scoped, not window-scoped -- a narrower,
      // window-only lock would not protect that step.
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `${userId}|${workDate}`,
      ]);

      const insertResult = await manager
        .createQueryBuilder()
        .insert()
        .into(DeviceScan)
        .values({
          deviceId: 'APP',
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
          accuracy: dto.accuracy ?? null,
          machineNo: 1000,
          deviceUserCode: employeeCode,
          teamMemberId: userId,
          scannedAt,
          receivedAt: new Date(),
          workDate,
          windowCode: matched?.code ?? null,
          counted: false,
          notCountedReason: matched ? null : 'outside_window',
          flag: null,
          lateMinutes: null,
          earlyLeaveMinutes: null,
          source: 'app',
          clientRequestId: dto.clientRequestId,
          // claude_prompt.txt (v151 §5.3): NULL whenever validation
          // deferred an error -- this value is never actually persisted in
          // that case, because a genuinely new insert throws
          // photoValidationError below (rolling the whole transaction
          // back) before this row is ever returned to the caller; on a
          // replay this value is never read at all (the existing row,
          // found by clientRequestId, is returned instead).
          photoStorageKey: photoValidationError ? null : validatedPhotoStorageKey,
        })
        // Targeted at the app-idempotency index only -- a conflict on the
        // existing, separate (device_id, device_user_code, scanned_at)
        // dedup index is a different target and is NOT suppressed by this
        // clause; it raises a normal, uncaught 23505 here, never mistaken
        // for a replay. Raw DB column names required -- this string is not
        // translated by TypeORM at all.
        .onConflict(`("user_id", "client_request_id") WHERE "source" = 'app' DO NOTHING`)
        .returning('*')
        .execute();

      if (insertResult.raw.length === 0) {
        // Idempotent replay: the single INSERT above never raised an
        // error (ON CONFLICT DO NOTHING suppressed it), so the
        // transaction is still healthy -- this SELECT is always safe to
        // run, unlike the existing processIncomingScan's own
        // catch-23505-then-query pattern (device-scans.service.ts:292-301,
        // documented as unsafe in v78/v79/v80/v81, not touched here).
        // Per the approved plan: a replay does not recompute counted
        // status or attendance flags -- that already happened, correctly,
        // when the original row was first inserted.
        const existing = await scanRepo.findOne({
          where: { teamMemberId: userId, clientRequestId: dto.clientRequestId },
        });
        if (!existing) {
          throw new InternalServerErrorException(
            'Idempotency key conflict could not be resolved to an existing event.',
            { errorCode: 'INTERNAL_SERVER_ERROR' },
          );
        }
        return { event: existing, replay: true };
      }

      // claude_prompt.txt (v151 §5.4): a genuinely NEW row was just
      // inserted -- this is NOT a replay, so a deferred photo validation
      // failure is no longer excusable and must reject the submission.
      // Throwing here rolls back the transaction (TypeORM's own
      // dataSource.transaction() behavior), discarding the insert; no
      // invalid/placeholder photo_storage_key is ever left committed.
      if (photoValidationError) {
        throw photoValidationError;
      }

      const insertedId = (insertResult.raw[0] as { id: string }).id;

      if (matched) {
        const group = await scanRepo.find({
          where: { deviceUserCode: employeeCode, workDate, windowCode: matched.code },
        });
        const recomputed = recomputeGroupCounted(group.map((g) => ({ id: g.id, scannedAt: g.scannedAt })));
        for (const r of recomputed) {
          const row = group.find((g) => g.id === r.id)!;
          const lateMinutes = r.counted ? computeLateMinutes(matched, row.scannedAt) : null;
          const earlyLeaveMinutes = r.counted ? computeEarlyLeaveMinutes(matched, row.scannedAt) : null;
          await scanRepo.update(r.id, {
            counted: r.counted,
            notCountedReason: r.reason,
            lateMinutes,
            earlyLeaveMinutes,
          });
        }
      }

      const dayRows = await scanRepo.find({ where: { deviceUserCode: employeeCode, workDate } });
      const flags = computeFlagForWorkDate(
        dayRows.map((r) => ({
          id: r.id,
          scannedAt: r.scannedAt,
          windowKind: windowDefs.find((w) => w.code === r.windowCode)?.kind ?? null,
        })),
      );
      for (const f of flags) {
        await scanRepo.update(f.id, { flag: f.flag });
      }

      const final = await scanRepo.findOne({ where: { id: insertedId } });
      if (!final) {
        throw new InternalServerErrorException(
          'The submitted event vanished during its own processing transaction.',
          { errorCode: 'INTERNAL_SERVER_ERROR' },
        );
      }
      return { event: final, replay: false };
    });
  }

  // claude_prompt.txt (v111 -- Phase 2 Implementation: Backend Pending
  // Checkout Resolution): implements the exact v110-corrected transaction
  // sequence (binding per v108/v109/v110). `submitEvent` above is entirely
  // unmodified -- this is a new, additive method, not a variant of it,
  // sharing only `resolveEmployeeEligibility` (unchanged) and the private
  // `findOldestPendingCheckout` (unchanged, called directly rather than
  // through `getStatus`, which is also unmodified).
  //
  // Step-by-step mapping to the mandatory sequence:
  //   1. resolveEmployeeEligibility -- below, outside the transaction,
  //      same as submitEvent's own step 1-2.
  //   2. this.dataSource.transaction(...) -- opens below.
  //   3. pg_advisory_xact_lock keyed on userId + the REQUESTED historical
  //      workDate (not yet validated). Using an unvalidated client value
  //      as a lock key is safe -- a lock key need only coordinate, not be
  //      trusted; correctness is enforced independently by steps 6-8
  //      below, not by this key's value. ISO8601 permits a full datetime
  //      string to also satisfy @IsDateString() -- `requestedWorkDate`
  //      below takes only the first 10 characters (always exactly the
  //      'YYYY-MM-DD' portion of any valid ISO8601 date or datetime
  //      string) so a client that sends a timestamp instead of a bare
  //      date still compares equal to the bare 'YYYY-MM-DD' strings
  //      TypeORM returns for the `date`-typed `work_date` column.
  //   4. scanRepo.findOne by {teamMemberId, clientRequestId} -- BEFORE any
  //      pending-state check, per v110's own correction of the v109 bug
  //      (a retry of an already-committed request must never be told
  //      "already resolved" instead of getting its own event back).
  //   5. Found -> workDate match: return as replay, no INSERT, no
  //      recompute. Mismatch: throw a distinct ConflictException -- never
  //      silently replay a different day's event, never fall through to
  //      a fresh insert reusing that clientRequestId.
  //   6. Not found -> independently recompute the oldest pending work
  //      date, scoped to this userId, via findOldestPendingCheckout
  //      (unchanged) -- dto.workDate is never trusted as authoritative.
  //   7. Reject if nothing is pending.
  //   8. Reject if the server's own oldest pending date differs from the
  //      request's.
  //   9. Construct scanned_at via the existing, verified
  //      combineDateWithBangkokTime explicit-offset pattern (never the
  //      millisecond-shift technique device-scan-rules.ts's own
  //      read-direction helpers use -- that technique is correct only for
  //      reading an already-absolute instant's Bangkok wall-clock time,
  //      not for constructing one from a calendar date + time-of-day).
  //  10. receivedAt = new Date() -- the actual request-receipt time.
  //  11. INSERT with the fixed values proved correct in v109 §4: the
  //      Leave-window group is guaranteed empty by step 6-8's own
  //      revalidation (a non-empty group would mean a counted Leave
  //      already existed, which would have already failed step 7/8), and
  //      the historical event's timestamp is always later in the day than
  //      any existing evidence for it -- so recomputeGroupCounted,
  //      computeFlagForWorkDate, computeLateMinutes, and
  //      computeEarlyLeaveMinutes are each proved unnecessary to call
  //      (none is invoked anywhere in this method), not merely skipped as
  //      an approximation. This is also exactly how no Fingerprint-sourced
  //      row is ever read or written by this method: no window- or
  //      day-scoped group is fetched at all.
  //  12. The same onConflict(...) clause submitEvent uses, targeted at the
  //      app-idempotency index only -- retained as v110's own final
  //      concurrency safeguard (the advisory lock is keyed by workDate,
  //      not by clientRequestId alone, so it alone would not catch a
  //      client reusing one clientRequestId across two different claimed
  //      workDates).
  //  13. If suppressed: re-fetch and apply the same workDate comparison as
  //      step 5.
  //  14. If it succeeds: re-fetch by id and return it, replay: false.
  //
  // A SEPARATE catch, around the INSERT specifically, maps a 23505 to
  // `already_resolved` ONLY when the violated constraint's own name is
  // exactly 'idx_device_scans_dedup' -- any other constraint name, or an
  // unrecognized 23505, is rethrown unchanged so it reaches the existing
  // global PostgresExceptionFilter rather than being mislabeled. The
  // existing isUniqueViolation() helper (device-scans.service.ts) is not
  // reused here: it checks the bare error code only, which was precise
  // enough at its own single-constraint call site but is not precise
  // enough here, where two different unique constraints could in
  // principle raise a 23505 against this exact statement.
  async resolvePendingCheckout(
    userId: string,
    dto: ResolvePendingCheckoutDto,
  ): Promise<ResolvePendingCheckoutResult> {
    const { employeeCode } = await this.resolveEmployeeEligibility(userId);
    const requestedWorkDate = dto.workDate.slice(0, 10);

    return this.dataSource.transaction(async (manager) => {
      const scanRepo = manager.withRepository(this.scanRepo);

      // Step 3.
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `${userId}|${requestedWorkDate}`,
      ]);

      // Step 4.
      const existingByClientRequestId = await scanRepo.findOne({
        where: { teamMemberId: userId, clientRequestId: dto.clientRequestId },
      });

      if (existingByClientRequestId) {
        // Step 5.
        if (existingByClientRequestId.workDate === requestedWorkDate) {
          return { event: existingByClientRequestId, replay: true };
        }
        throw new ConflictException(
          'This request ID was already used to resolve a different work date.',
          { errorCode: 'APP_ATTENDANCE_CLIENT_REQUEST_ID_WORKDATE_MISMATCH' },
        );
      }

      // Step 6.
      const rawWindows = await this.deviceScansService.findAllWindows();
      const windowDefs = toWindowDefs(rawWindows);
      const leaveWindows = rawWindows.filter((w) => w.kind === 'out');

      if (leaveWindows.length !== 1) {
        // Same guard getStatus's own v107 §2 logic applies -- never
        // silently pick one, never proceed on an ambiguous configuration.
        throw new ConflictException(
          'Pending Checkout cannot be resolved while the Leave window configuration is ambiguous.',
          { errorCode: 'APP_ATTENDANCE_INVALID_LEAVE_WINDOW_CONFIGURATION' },
        );
      }
      const leaveWindow = leaveWindows[0];

      const serverTime = new Date();
      const currentWorkDate = computeWorkDate(serverTime, windowDefs);

      const countedRowsForUser = await scanRepo.find({
        where: { teamMemberId: userId, counted: true, workDate: LessThan(currentWorkDate) },
        select: { id: true, source: true, scannedAt: true, workDate: true, windowCode: true },
        order: { workDate: 'ASC', scannedAt: 'ASC' },
      });

      const pendingCheckout = this.findOldestPendingCheckout(countedRowsForUser, windowDefs, leaveWindow);

      // Step 7.
      if (!pendingCheckout) {
        throw new ConflictException('No pending checkout exists to resolve.', {
          errorCode: 'APP_ATTENDANCE_NO_PENDING_CHECKOUT',
        });
      }

      // Step 8.
      if (pendingCheckout.workDate !== requestedWorkDate) {
        throw new ConflictException(
          `The requested work date does not match the oldest pending work date (${pendingCheckout.workDate}).`,
          { errorCode: 'APP_ATTENDANCE_PENDING_CHECKOUT_WORKDATE_MISMATCH' },
        );
      }

      if (leaveWindow.referenceTime === null) {
        // Defensive: a Leave window with no configured reference_time has
        // no defined effective check-out time -- never silently default
        // one, since that would be inventing a business rule rather than
        // reading it from configuration.
        throw new ConflictException(
          'The configured Leave window has no reference time; Pending Checkout cannot be resolved.',
          { errorCode: 'APP_ATTENDANCE_LEAVE_WINDOW_MISSING_REFERENCE_TIME' },
        );
      }

      // Step 9.
      const scannedAt = combineDateWithBangkokTime(
        new Date(`${pendingCheckout.workDate}T00:00:00+07:00`),
        leaveWindow.referenceTime,
      );
      // Step 10.
      const receivedAt = new Date();

      let insertResult: InsertResult;
      try {
        insertResult = await manager
          .createQueryBuilder()
          .insert()
          .into(DeviceScan)
          .values({
            deviceId: 'APP',
            machineNo: 1000,
            deviceUserCode: employeeCode,
            teamMemberId: userId,
            scannedAt,
            receivedAt,
            workDate: pendingCheckout.workDate,
            windowCode: leaveWindow.code,
            counted: true,
            notCountedReason: null,
            flag: null,
            lateMinutes: null,
            earlyLeaveMinutes: null,
            source: 'app',
            clientRequestId: dto.clientRequestId,
            // claude_prompt.txt (v151 §5.5): deliberately omitted (stays
            // NULL, the column's own no-default) -- this is a synthetic,
            // retroactively-created row with no actual photo capture
            // event; a fake/placeholder key must never be generated for
            // it.
          })
          // Step 12. Same target as submitEvent's own clause.
          .onConflict(`("user_id", "client_request_id") WHERE "source" = 'app' DO NOTHING`)
          .returning('*')
          .execute();
      } catch (err) {
        // claude_prompt.txt (v112 finding D -- v113 Correction B): the
        // constraint-name check alone was not sufficient -- the error
        // CODE must also be confirmed as PostgreSQL's unique_violation
        // (23505) before mapping to already_resolved. Neither field alone
        // is trusted: a bare code check would not distinguish which
        // constraint fired, and a bare constraint-name check (the v111
        // gap) does not confirm the error is actually a unique violation
        // at all. Both TypeORM QueryFailedError shapes are handled --
        // some drivers/versions expose `code`/`constraint` directly on
        // the error, others nest the raw pg error under `driverError`.
        const code = (err as { code?: string; driverError?: { code?: string } })?.code
          ?? (err as { driverError?: { code?: string } })?.driverError?.code;
        const constraint = (err as { constraint?: string; driverError?: { constraint?: string } })?.constraint
          ?? (err as { driverError?: { constraint?: string } })?.driverError?.constraint;
        if (code === '23505' && constraint === 'idx_device_scans_dedup') {
          throw new ConflictException('This pending checkout has already been resolved.', {
            errorCode: 'APP_ATTENDANCE_PENDING_CHECKOUT_ALREADY_RESOLVED',
          });
        }
        throw err;
      }

      if (insertResult.raw.length === 0) {
        // Step 13.
        const existing = await scanRepo.findOne({
          where: { teamMemberId: userId, clientRequestId: dto.clientRequestId },
        });
        if (!existing) {
          throw new InternalServerErrorException(
            'Idempotency key conflict could not be resolved to an existing event.',
            { errorCode: 'INTERNAL_SERVER_ERROR' },
          );
        }
        if (existing.workDate !== requestedWorkDate) {
          throw new ConflictException(
            'This request ID was already used to resolve a different work date.',
            { errorCode: 'APP_ATTENDANCE_CLIENT_REQUEST_ID_WORKDATE_MISMATCH' },
          );
        }
        return { event: existing, replay: true };
      }

      // Step 14.
      const insertedId = (insertResult.raw[0] as { id: string }).id;
      const final = await scanRepo.findOne({ where: { id: insertedId } });
      if (!final) {
        throw new InternalServerErrorException(
          'The resolved event vanished during its own processing transaction.',
          { errorCode: 'INTERNAL_SERVER_ERROR' },
        );
      }
      return { event: final, replay: false };
    });
  }

  // claude_prompt.txt (Phase 1 -- Implement Cross-Source Pending Checkout
  // Detection; v107 -- Optimize Pending Checkout Query and Validate Leave
  // Window Configuration): read-only detection of an unresolved prior work
  // date, per Phase 1's Business Rules 1-9.
  //
  // Rule 1/2 (hr.device_scans as the single source of truth; both sources
  // participate): grouping/evidence below never filters by `source` -- a
  // counted event from either 'app' or 'fingerprint' equally counts as
  // Check-in evidence (Rule 3) or closes the day (Rule 4).
  //
  // Rule 6 (only counted=true events establish evidence): enforced by the
  // caller (`getStatus`'s own `counted: true` query filter, v107) -- a
  // `counted=false` row is never even fetched, let alone passed in here.
  //
  // Rule 5 (`lunch_out` / kind='lunch' must never be treated as Leave):
  // enforced by matching Check-in rows specifically by `kind === 'out'`/
  // `'in'` (not by a literal code string), mirroring the same kind-based
  // distinction `computeLateMinutes`/`computeEarlyLeaveMinutes`
  // (device-scan-rules.ts) already use elsewhere in this codebase.
  //
  // Rule 7 (only work dates earlier than the current Bangkok work date):
  // v107 moved this into the caller's own database query
  // (`workDate: LessThan(currentWorkDate)`) -- every row reaching this
  // method already satisfies Rule 7, so the redundant in-memory
  // `row.workDate >= currentWorkDate` check from Phase 1 was removed here.
  //
  // Rule 9 (oldest pending work date first): the candidate work dates are
  // sorted ascending before the first unresolved one is returned.
  //
  // v107 §2 (Validate Leave Window Configuration): this method no longer
  // selects a Leave window itself -- the caller (`getStatus`) now counts
  // every `kind === 'out'` window first and only calls this method when
  // exactly one exists, passing that single, already-validated window in
  // directly. This method therefore no longer makes any assumption about
  // `sortOrder` identifying "the" Leave window -- it simply trusts the one
  // window it was explicitly given.
  private findOldestPendingCheckout(
    countedRowsForUser: DeviceScan[],
    windowDefs: WindowDef[],
    leaveWindow: AttendanceWindow,
  ): PendingCheckout | null {
    const byWorkDate = new Map<string, DeviceScan[]>();
    for (const row of countedRowsForUser) {
      const rows = byWorkDate.get(row.workDate) ?? [];
      rows.push(row);
      byWorkDate.set(row.workDate, rows);
    }

    const candidateWorkDates = [...byWorkDate.keys()].sort(); // Rule 9

    for (const workDate of candidateWorkDates) {
      const rows = byWorkDate.get(workDate)!;

      const hasCountedLeave = rows.some((r) => r.windowCode === leaveWindow.code); // Rule 4
      if (hasCountedLeave) continue; // this work date is already closed

      const countedInRows = rows.filter(
        (r) => windowDefs.find((w) => w.code === r.windowCode)?.kind === 'in', // Rule 3
      );
      if (countedInRows.length === 0) continue; // no Check-in evidence this day -- nothing to report

      // "the original in event": the latest counted in-kind event that
      // day -- mirrors claude_prompt.txt's own v104-audited example
      // (afternoon_in, the later of two possible in-kind windows,
      // standing in for "the check-in this Leave would have closed").
      const originalInEvent = countedInRows.reduce((latest, r) =>
        r.scannedAt > latest.scannedAt ? r : latest,
      );

      return {
        workDate,
        windowCode: leaveWindow.code,
        referenceTime: leaveWindow.referenceTime,
        originalInEvent: {
          id: originalInEvent.id,
          source: originalInEvent.source,
          scannedAt: originalInEvent.scannedAt,
          windowCode: originalInEvent.windowCode,
        },
      };
    }

    return null;
  }

  // claude_prompt.txt (v84): never inserts or modifies any event -- the
  // only two read-only pure-function calls are findWindow/computeWorkDate
  // against the current server timestamp, exactly as v81 §5/v82 §5
  // specified. Always scoped to the authenticated userId passed in by the
  // controller from @CurrentUser() -- never a client-supplied id.
  //
  // claude_prompt.txt (Phase 1 -- Implement Cross-Source Pending Checkout
  // Detection): `loadWindowDefs()`'s own single `findAllWindows()` call is
  // inlined here (instead of calling that private method) so this method
  // also keeps the raw `AttendanceWindow[]` list in scope -- needed for
  // `pendingCheckout.referenceTime`'s raw time string, which `WindowDef`
  // does not carry (only pre-converted minutes) -- without adding a
  // second database round trip for the same table.
  async getStatus(userId: string): Promise<AppAttendanceStatus> {
    const rawWindows = await this.deviceScansService.findAllWindows();
    const windowDefs = toWindowDefs(rawWindows);
    const serverTime = new Date();
    const currentWorkDate = computeWorkDate(serverTime, windowDefs);
    const currentWindow = findWindow(windowDefs, serverTime);

    const latestEvent = await this.scanRepo.findOne({
      where: { teamMemberId: userId },
      order: { scannedAt: 'DESC' },
    });
    const latestCountedEvent = await this.scanRepo.findOne({
      where: { teamMemberId: userId, counted: true },
      order: { scannedAt: 'DESC' },
    });

    // claude_prompt.txt (Phase 1; v107 §1 "Optimize the Database Query"):
    // scoped to this authenticated userId exactly like every other query
    // in this method -- never a client-supplied identity (Business Rule
    // 8). v107 pushes Rule 7's `work_date < currentWorkDate` condition
    // directly into the database query (`LessThan`, the same TypeORM
    // operator `device-scans.service.ts` already uses via `Between`) --
    // this computes the identical boolean condition Phase 1 evaluated
    // immediately after the fetch, just inside the WHERE clause instead
    // of in TypeScript, so detection behavior is unchanged while rows for
    // today's own work date are no longer fetched/hydrated at all. No
    // lookback limit is introduced -- every historical work date before
    // currentWorkDate remains selectable, unbounded, exactly as Phase 1
    // intended. `select` is narrowed to the five fields
    // `findOldestPendingCheckout` actually reads (`id`, `source`,
    // `scannedAt`, `workDate`, `windowCode`) -- verified by tracing every
    // property access in that method (see its own comment above); the
    // object-form `select` (not the deprecated array-of-keys form) is
    // used because TypeORM 0.3.31 (the version actually installed in
    // this project's node_modules, satisfying package.json's `^0.3.20`)
    // marks `FindOptionsSelectByString` "@deprecated will be removed in
    // the next version."
    const countedRowsForUser = await this.scanRepo.find({
      where: { teamMemberId: userId, counted: true, workDate: LessThan(currentWorkDate) },
      select: { id: true, source: true, scannedAt: true, workDate: true, windowCode: true },
      order: { workDate: 'ASC', scannedAt: 'ASC' },
    });

    // claude_prompt.txt (v107 §2 "Validate Leave Window Configuration"):
    // identify every `kind === 'out'` window before doing anything else
    // with it -- never silently take the first match. Exactly one is
    // required for Pending Checkout detection to proceed at all; this
    // check makes no assumption that `sortOrder` identifies which one is
    // authoritative, because when there is more than one, none of them is
    // trusted, rather than picking one by any ordering.
    const leaveWindows = rawWindows.filter((w) => w.kind === 'out');

    let pendingCheckout: PendingCheckout | null = null;
    let pendingCheckoutCheckStatus: PendingCheckoutCheckStatus = 'ok';

    if (leaveWindows.length === 1) {
      pendingCheckout = this.findOldestPendingCheckout(countedRowsForUser, windowDefs, leaveWindows[0]);
    } else {
      // v107 §2: skip computation for this request without throwing --
      // this must never fail the whole status endpoint, which also
      // carries currentWorkDate/latestEvent/etc. that are unrelated to
      // this specific misconfiguration. A clear, distinct, searchable
      // backend warning is logged instead (existing convention: `new
      // Logger(X.name)` + `this.logger.warn(...)`, matching
      // DeviceReceiverService/JobPartService/AutoCloseSessionsTask).
      pendingCheckoutCheckStatus = 'invalid_leave_window_configuration';
      this.logger.warn(
        `[PendingCheckout] Invalid Leave window configuration: expected exactly one attendance window with kind='out', found ${leaveWindows.length}. Skipping Pending Checkout detection for userId=${userId}.`,
      );
    }

    return {
      serverTime,
      currentWorkDate,
      currentWindowCode: currentWindow?.code ?? null,
      latestEvent,
      latestCountedEvent,
      latestEventCounted: latestEvent?.counted ?? null,
      latestEventNotCountedReason: latestEvent?.notCountedReason ?? null,
      latestEventFlag: latestEvent?.flag ?? null,
      pendingCheckout,
      pendingCheckoutCheckStatus,
    };
  }

  // claude_prompt.txt (v140 -- Implement Self-Service My Scans API;
  // v143 -- Backend API Integration: Work Date Filtering & Overtime
  // Exposure): scoped unconditionally to `userId` -- the controller's own
  // `@CurrentUser().id`, never a client-supplied value (there is no
  // `employeeId`/`userId` field anywhere on QueryMyScansDto for a caller
  // to even attempt to supply). `counted: true` is always applied, never
  // optional. Each row stays an individual DeviceScan event; no
  // aggregation into an hr.attendance_records-style daily summary, and no
  // SQL GROUP BY of any kind (see PROGRESS_LOG.md's v139 investigation for
  // why the two must not be conflated, and this round's own task for the
  // explicit "no aggregation" constraint). `.find()`, not `.findAndCount()`
  // -- same bare-array, no-total-count convention `ClockAttendanceService
  // .findAll()`/`findForEmployee()` already use for this same kind of
  // self-service paginated read. `from`/`to` now filter `work_date`
  // (v143 §Phase 3) -- see `buildWorkDateWhere()` above; this was v140's
  // `scanned_at`-based filter, changed because the finalized Flutter Scan
  // History table groups/filters by the scan's assigned attendance work
  // date, not its raw timestamp's calendar day (which can differ, e.g. a
  // post-midnight scan). Every mapped `DeviceScan` entity property --
  // including `overTime` (v143 §Phase 2/4, added to the entity, not
  // selected/computed here) -- is returned as-is; nothing in this method
  // narrows or recalculates it.
  async getMyScans(userId: string, options?: MyScansQueryOptions): Promise<DeviceScan[]> {
    assertValidMyScansQuery(options);

    // claude_prompt.txt (v140): the same `as FindOptionsWhere<...>` cast
    // clock.service.ts's own `findAll()` already applies to its
    // structurally identical `buildTimestampWhere(...)` spread --
    // `Between()`/`MoreThanOrEqual()`/`LessThanOrEqual()` infer as
    // `FindOperator<unknown>` when spread into an object literal, which a
    // bare `: FindOptionsWhere<DeviceScan>` annotation (rather than a
    // cast) does not structurally accept.
    const findOptions: FindManyOptions<DeviceScan> = {
      where: {
        teamMemberId: userId,
        counted: true,
        ...buildWorkDateWhere(options),
      } as FindOptionsWhere<DeviceScan>,
      order: { scannedAt: 'DESC', id: 'DESC' },
    };

    if (options?.limit) {
      findOptions.take = options.limit;
      findOptions.skip = ((options.page ?? 1) - 1) * options.limit;
    }

    return this.scanRepo.find(findOptions);
  }
}
