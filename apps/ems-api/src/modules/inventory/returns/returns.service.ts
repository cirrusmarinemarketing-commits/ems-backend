import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { Return, ReturnStatus } from './entities/return.entity';
import { ReturnLine, ReturnLineCondition } from './entities/return-line.entity';
import { ReturnLineLotAllocation } from './entities/return-line-lot-allocation.entity';
import { CreateReturnDto } from './dto/create-return.dto';
import { UpdateReturnDto } from './dto/update-return.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { attachUserNames } from '../../../common/attach-user-name.util';
import { PermissionsService } from '../../auth/permissions.service';
import { computeReturnEligibility, computeReturnAllocationCosts, ReturnEligibility } from './return-eligibility.util';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: same shape as RequisitionsService (Round 2).
//
// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"): createReturn() and approveReturn() now both run the
// same locking protocol this task requires ("Apply the same locking and
// validation protocol to every code path that can create or approve a
// Return") -- lock the affected source Requisition Line rows FOR UPDATE,
// in ascending-id (stable sorted) order, inside one transaction, before
// the insert/update that triggers the database's own re-validation. The
// actual capacity/policy enforcement still lives in the database triggers
// (inventory.return_lines_validate_capacity on INSERT,
// inventory.returns_on_status_change on approval -- see
// 1796195000000-ReturnWorkflowPhase2.ts) -- this service's own locking is
// what makes those triggers' aggregate queries see a consistent,
// serialized snapshot under concurrency, not a second copy of the
// business rules.
//
// Authorization (Section 4): creation is permitted to the Requisition
// owner of every referenced line, or a delegate holding `returns.create`
// (checked once per request via PermissionsService, the one place this
// app's RBAC logic lives -- never duplicated into SQL). When the actor is
// a delegate (not the owner of every referenced line), the transaction
// sets a session-local trust flag the relaxed `return_lines_check_ownership`
// trigger reads, so the one existing DB-level ownership check still
// protects against any insert that did not go through this verified path
// -- see the migration's own top comment for why this, and not an
// RBAC-aware trigger, was chosen. Approval requires `returns.approve` and
// rejects self-approval in the service (defense-in-depth alongside the
// trigger's own identical, pure data-level check).
@Injectable()
export class ReturnsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly requestExpiryService: RequestExpiryService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private async lockRequisitionLines(manager: EntityManager, requisitionLineIds: string[]): Promise<void> {
    const distinctSorted = Array.from(new Set(requisitionLineIds)).sort();
    if (distinctSorted.length === 0) return;
    await manager.query(
      `SELECT id FROM inventory.requisition_lines WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
      [distinctSorted],
    );
  }

  async createReturn(dto: CreateReturnDto, returnedBy: string) {
    await this.requestExpiryService.expireStaleRequests();

    const requisitionLineIds = Array.from(new Set(dto.lines.map((l) => l.requisitionLineId)));

    try {
      return await this.dataSource.transaction(async (manager) => {
        await this.lockRequisitionLines(manager, requisitionLineIds);

        const owners: { id: string; requested_by: string }[] = await manager.query(
          `SELECT rl.id, r.requested_by
           FROM inventory.requisition_lines rl
           JOIN inventory.requisitions r ON r.id = rl.requisition_id
           WHERE rl.id = ANY($1::uuid[])`,
          [requisitionLineIds],
        );
        if (owners.length !== requisitionLineIds.length) {
          const found = new Set(owners.map((o) => o.id));
          const missing = requisitionLineIds.filter((id) => !found.has(id));
          throw new NotFoundException(`Requisition line(s) not found: ${missing.join(', ')}`);
        }

        const isOwnerOfEveryLine = owners.every((o) => o.requested_by === returnedBy);
        if (!isOwnerOfEveryLine) {
          // Full assertPermission (not just a raw code check) -- applies
          // this user's access_scope the same way every other
          // permission-gated action in this app does, consistent with
          // PermissionsService being the one place that logic lives.
          await this.permissionsService.assertPermission(returnedBy, 'returns.create');
          // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2
          // Finalization & Integration"), Section 1: this SET LOCAL is
          // NOT a security boundary and must never be described as one.
          // It is a plain Postgres session-local custom GUC -- any
          // session connecting with this application's own database
          // credentials can set it to 'true' directly and skip this
          // assertPermission() call entirely (confirmed: ems-backend/.env
          // connects as the `postgres` superuser, so "a caller with
          // database access" here means "a caller with the app's own,
          // maximal DB credentials" -- no GRANT/REVOKE inside this task's
          // scope can restrict that further). The real, sole
          // authorization boundary is the assertPermission() call above:
          // it runs in this trusted Node process and is the only thing
          // that gates whether this line of code is ever reached for a
          // non-owner. This flag's only real job is catching an
          // *accidental* application-code path that tries to insert a
          // delegate Return without having called assertPermission()
          // first -- defense against a bug, not against an attacker who
          // already holds the app's own DB role. See
          // return-workflow-phase3-security.integration.spec.ts for a
          // test that demonstrates the bypass directly (raw SQL sets this
          // flag and inserts without ever calling this service) and the
          // Phase 3 progress report for the full writeup.
          await manager.query(`SET LOCAL app.return_delegate_authorized = 'true'`);
        }

        const returnsRepo = manager.getRepository(Return);
        const linesRepo = manager.getRepository(ReturnLine);

        const ret = await returnsRepo.save(
          returnsRepo.create({
            returnedBy,
            status: ReturnStatus.PENDING,
            evidenceImagePath: dto.evidenceImagePath ?? null,
            returnerName: dto.returnerName ?? null,
            actualReturnDate: dto.actualReturnDate ?? null,
            note: dto.note ?? null,
          }),
        );

        const lines: ReturnLine[] = [];
        for (const lineDto of dto.lines) {
          lines.push(
            await linesRepo.save(
              linesRepo.create({
                returnId: ret.id,
                requisitionLineId: lineDto.requisitionLineId,
                quantity: lineDto.quantity.toString(),
                condition: lineDto.condition ?? ReturnLineCondition.GOOD,
                remark: lineDto.remark ?? null,
              }),
            ),
          );
        }

        return { return: ret, lines };
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof ForbiddenException) throw error;
      rethrowDbError(error);
    }
  }

  private async attachNames(returns: Return[]): Promise<Return[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(
      manager, returns, (r) => r.returnedBy,
      (r, name) => (r.returnedByName = name),
      (r, nickname) => (r.returnedByNickname = nickname),
    );
    await attachUserNames(
      manager, returns, (r) => r.reviewedBy,
      (r, name) => (r.reviewedByName = name),
      (r, nickname) => (r.reviewedByNickname = nickname),
    );
    return returns;
  }

  async findAll(workOrderId?: string): Promise<Return[]> {
    await this.requestExpiryService.expireStaleRequests();
    const query = this.dataSource.getRepository(Return).createQueryBuilder('r').orderBy('r.createdAt', 'DESC');
    if (workOrderId) {
      query.andWhere(
        `EXISTS (
          SELECT 1
          FROM inventory.return_lines rl
          JOIN inventory.requisition_lines ql ON ql.id = rl.requisition_line_id
          JOIN inventory.requisitions q ON q.id = ql.requisition_id
          WHERE rl.return_id = r.id AND q.work_order_id = :workOrderId
        )`,
        { workOrderId },
      );
    }
    const returns = await query.getMany();
    return this.attachNames(returns);
  }

  // Section 5: Return detail now also exposes, per line, the same derived
  // quantities/policy/status Requisition detail exposes, plus this
  // Return's own stored automatic Lot allocations.
  async findOne(id: string): Promise<Return & { lines: (ReturnLine & { eligibility: ReturnEligibility; allocations: ReturnLineLotAllocation[] })[] }> {
    await this.requestExpiryService.expireStaleRequests();
    return this.findOneWithManager(this.dataSource.manager, id);
  }

  async approveReturn(id: string, reviewedBy: string): Promise<Return> {
    await this.requestExpiryService.expireStaleRequests();
    await this.permissionsService.assertPermission(reviewedBy, 'returns.approve');

    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(Return);
        const ret = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!ret) throw new NotFoundException(`Return ${id} not found`);
        if (ret.status !== ReturnStatus.PENDING) {
          throw new BadRequestException('Only a pending return can be approved');
        }
        if (ret.returnedBy === reviewedBy) {
          throw new ForbiddenException(
            'A return cannot be approved by the same user who created it',
            { errorCode: 'PERMISSION_DENIED' },
          );
        }

        const lines = await manager.getRepository(ReturnLine).find({ where: { returnId: id } });
        await this.lockRequisitionLines(manager, lines.map((l) => l.requisitionLineId));

        ret.status = ReturnStatus.APPROVED;
        ret.reviewedBy = reviewedBy;
        ret.reviewedAt = new Date();
        // inventory.returns_on_status_change (database trigger) does the
        // real work on this same UPDATE: re-validates policy/quantity
        // against actual issued quantity, rejects self-approval again at
        // the data level, and FIFO-allocates stock/damaged-item effects
        // across the original issue Lots -- not duplicated here.
        return await repo.save(ret);
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException || error instanceof ForbiddenException) throw error;
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: One-Pass Audit,
  // Remediation & Completion"), Section 1: confirmed, by direct
  // inspection before this round's changes, that rejectReturn() took NO
  // lock at all and ran outside any transaction -- a plain findOne()
  // (no FOR UPDATE) followed by repo.save(), which TypeORM issues as an
  // unconditional `UPDATE returns SET ... WHERE id = $1` with no status
  // re-check in its own WHERE clause. That is a real, confirmed defect,
  // not a hypothetical one: a concurrent approveReturn()/cancelReturn()/
  // editReturn()/expireStaleRequests() transition landing between this
  // function's own read and write would be silently overwritten --
  // "rejected" could resurrect a Return that had already been correctly
  // approved, cancelled, or expired. Fixed by adopting the exact same
  // lock order every other mutating path in this file already uses:
  // one transaction, `pessimistic_write` on the Return header first (the
  // same resource approveReturn()/editReturn() lock first), re-checking
  // `status === PENDING` only AFTER acquiring that lock (not from the
  // stale pre-lock read) -- so a return that was concurrently settled by
  // any other path is correctly reported as no-longer-pending instead of
  // being silently clobbered.
  async rejectReturn(id: string, reviewedBy: string): Promise<Return> {
    await this.requestExpiryService.expireStaleRequests();
    await this.permissionsService.assertPermission(reviewedBy, 'returns.approve');

    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(Return);
        const ret = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!ret) throw new NotFoundException(`Return ${id} not found`);
        if (ret.status !== ReturnStatus.PENDING) {
          throw new BadRequestException('Only a pending return can be rejected');
        }
        ret.status = ReturnStatus.REJECTED;
        ret.reviewedBy = reviewedBy;
        ret.reviewedAt = new Date();
        return await repo.save(ret);
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) throw error;
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2 Finalization &
  // Integration"), Section 2: the creator of a pending Return may change
  // its lines (quantity, condition/remark, or which source Requisition
  // Line a line points to) and/or its descriptive header fields. Only the
  // creator (`returnedBy`) may do this -- the existing authorization
  // architecture has no dedicated "edit someone else's Return" permission
  // and this task does not establish one, so (per this session's own
  // standing "do not invent role assignments the evidence cannot
  // establish") no one else is permitted, including a `returns.create`
  // delegate who was not the one who actually created it.
  //
  // Implemented as delete-every-existing-line-then-reinsert-the-new-set,
  // inside one transaction, rather than a per-line UPDATE: the existing
  // `trg_return_lines_validate_capacity` (BEFORE INSERT) and
  // `trg_return_lines_check_ownership` (BEFORE INSERT) triggers already
  // give exactly the revalidation this task asks for ("a modification
  // must revalidate all affected Requisition Lines and their return
  // capacity") the moment the new lines are inserted -- no new trigger
  // was needed. `v_pending_other`/`v_approved` in that trigger already
  // exclude `rtl.return_id <> NEW.return_id`, so deleting this Return's
  // own old lines first and re-inserting under the same return_id is
  // self-consistent without any special-casing.
  //
  // Locking order matches createReturn()/approveReturn() exactly (the
  // Return header first, pessimistic_write, then every affected
  // requisition_lines row, stable-sorted): this is what serializes an
  // edit against a concurrent approve/reject/another edit of the *same*
  // Return, and against a concurrent create/approve touching the *same*
  // source Requisition Line. The locked requisition_lines set is the
  // UNION of the old and new line ids (not just the new ones) -- when an
  // edit moves a line to a different source Requisition Line ("changing
  // source Requisition Lines" in this task's own test list), the old
  // line's reservation is being freed by the DELETE in this same
  // transaction and must be locked too, or a concurrent approveReturn()
  // racing against that old line would not be serialized against this
  // edit at all.
  async editReturn(id: string, dto: UpdateReturnDto, actorId: string) {
    await this.requestExpiryService.expireStaleRequests();

    try {
      return await this.dataSource.transaction(async (manager) => {
        const returnsRepo = manager.getRepository(Return);
        const ret = await returnsRepo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!ret) throw new NotFoundException(`Return ${id} not found`);
        if (ret.returnedBy !== actorId) {
          throw new ForbiddenException('Only the creator of a Return may edit it', { errorCode: 'PERMISSION_DENIED' });
        }
        if (ret.status !== ReturnStatus.PENDING) {
          throw new BadRequestException('Only a pending return can be edited');
        }

        const linesRepo = manager.getRepository(ReturnLine);
        const existingLines = await linesRepo.find({ where: { returnId: id } });

        if (dto.lines) {
          const oldLineIds = existingLines.map((l) => l.requisitionLineId);
          const newLineIds = dto.lines.map((l) => l.requisitionLineId);
          await this.lockRequisitionLines(manager, [...oldLineIds, ...newLineIds]);

          // claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: One-Pass
          // Audit, Remediation & Completion"), Section 1/4: confirmed, by
          // a probe test, to be a real defect this round found and fixed
          // -- editReturn() never re-established the delegate-authorized
          // session flag createReturn() sets, so even a legitimate
          // `returns.create` delegate re-submitting their own, already-
          // created delegate Return's existing lines was rejected by the
          // ownership trigger on every edit. The ownership check is
          // re-evaluated per INSERT, every time, by design (see the
          // migration's own comment) -- it cannot be satisfied once at
          // creation and silently skipped later. Fixed by running the
          // exact same owner-or-delegate check createReturn() runs,
          // against the NEW line set (the one about to be inserted), and
          // setting the same session-local trust flag when needed.
          const newLineOwners: { id: string; requested_by: string }[] = await manager.query(
            `SELECT rl.id, r.requested_by
             FROM inventory.requisition_lines rl
             JOIN inventory.requisitions r ON r.id = rl.requisition_id
             WHERE rl.id = ANY($1::uuid[])`,
            [Array.from(new Set(newLineIds))],
          );
          const isOwnerOfEveryNewLine = newLineOwners.every((o) => o.requested_by === actorId);
          if (!isOwnerOfEveryNewLine) {
            await this.permissionsService.assertPermission(actorId, 'returns.create');
            await manager.query(`SET LOCAL app.return_delegate_authorized = 'true'`);
          }

          await linesRepo.delete({ returnId: id });

          for (const lineDto of dto.lines) {
            await linesRepo.save(
              linesRepo.create({
                returnId: id,
                requisitionLineId: lineDto.requisitionLineId,
                quantity: lineDto.quantity.toString(),
                condition: lineDto.condition ?? ReturnLineCondition.GOOD,
                remark: lineDto.remark ?? null,
              }),
            );
          }
        }

        if (dto.evidenceImagePath !== undefined) ret.evidenceImagePath = dto.evidenceImagePath;
        if (dto.returnerName !== undefined) ret.returnerName = dto.returnerName;
        if (dto.actualReturnDate !== undefined) ret.actualReturnDate = dto.actualReturnDate;
        if (dto.note !== undefined) ret.note = dto.note;
        await returnsRepo.save(ret);

        return this.findOneWithManager(manager, id);
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException || error instanceof ForbiddenException) throw error;
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt (Section 2): "A creator may cancel/withdraw their
  // own pending Return. Cancellation must release its reserved capacity
  // immediately." Implemented as a pure status flip to the new
  // ReturnStatus.CANCELLED value (see
  // 1796196000000-ReturnStatusCancelledEnum.ts) -- no explicit "release"
  // bookkeeping is needed because every pending-capacity computation in
  // this codebase (return_lines_validate_capacity, returns_on_status_change's
  // own v_pending_other, return-eligibility.util.ts, dashboard.service.ts)
  // already sums `WHERE status = 'pending'` as an allow-list, so a
  // cancelled Return stops reserving capacity the instant this UPDATE
  // commits, identically to how rejection/expiry already behave today.
  // Same creator-only restriction and same pending-only restriction as
  // editReturn() above, for the same reasons.
  // claude_prompt.txt (Section 1): same confirmed defect and same fix as
  // rejectReturn() above -- cancelReturn() previously took no lock and
  // ran outside any transaction either. Same lock order (header
  // pessimistic_write first, status re-checked only after the lock).
  async cancelReturn(id: string, actorId: string): Promise<Return> {
    await this.requestExpiryService.expireStaleRequests();

    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(Return);
        const ret = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!ret) throw new NotFoundException(`Return ${id} not found`);
        if (ret.returnedBy !== actorId) {
          throw new ForbiddenException('Only the creator of a Return may cancel it', { errorCode: 'PERMISSION_DENIED' });
        }
        if (ret.status !== ReturnStatus.PENDING) {
          throw new BadRequestException('Only a pending return can be cancelled');
        }
        ret.status = ReturnStatus.CANCELLED;
        return await repo.save(ret);
      });
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException || error instanceof ForbiddenException) throw error;
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("Issue 5 -- Requisition Line Unit Cost Snapshot,
  // Phase 2: Implementation"), Section 3: each stored allocation is now
  // also enriched with its own recovered cost (computeReturnAllocationCosts,
  // return-eligibility.util.ts) -- a read-only, computed addition to the
  // same existing `allocations` array this endpoint already returned; no
  // change to what allocations exist, how they are created, or the
  // existing FIFO allocation rules themselves.
  private async findOneWithManager(manager: EntityManager, id: string) {
    const ret = await manager.getRepository(Return).findOne({ where: { id } });
    if (!ret) throw new NotFoundException(`Return ${id} not found`);
    await this.attachNames([ret]);
    const lines = await manager.getRepository(ReturnLine).find({ where: { returnId: id } });
    const enrichedLines = await Promise.all(
      lines.map(async (line) => {
        const eligibility = await computeReturnEligibility(manager, line.requisitionLineId, ret.id);
        const allocations = await manager.getRepository(ReturnLineLotAllocation).find({ where: { returnLineId: line.id } });
        const costByAllocationId = await computeReturnAllocationCosts(manager, allocations);
        const enrichedAllocations = allocations.map((allocation) => ({
          ...allocation,
          ...(costByAllocationId.get(allocation.id) ?? { costPerUnitSnapshot: null, reversedCost: null }),
        }));
        return { ...line, eligibility, allocations: enrichedAllocations };
      }),
    );
    return { ...ret, lines: enrichedLines };
  }
}
