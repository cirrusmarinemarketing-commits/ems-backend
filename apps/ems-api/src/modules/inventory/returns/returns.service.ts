import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Return, ReturnStatus } from './entities/return.entity';
import { ReturnLine, ReturnLineCondition } from './entities/return-line.entity';
import { CreateReturnDto } from './dto/create-return.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { RequestExpiryService } from '../request-expiry/request-expiry.service';
import { attachUserNames } from '../../../common/attach-user-name.util';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: same shape as RequisitionsService (Round 2).
// Return requests never reserve stock (no FIFO trigger on return_lines at
// all, confirmed against the Round 1 migration), so createReturn() has no
// "insufficient stock" case to catch -- only the ownership check
// (inventory.return_lines_check_ownership, raises P0001, caught the same
// way by rethrowDbError) and the return-policy/cumulative-quantity checks
// at approval time (inventory.returns_on_status_change, also P0001).
//
// claude_prompt.txt ("Round 4: Approval routes"): approveReturn()/
// rejectReturn() are now wired to real routes (see
// returns.controller.ts), protected only by JwtAuthGuard, no permission
// check of any kind -- "Who is allowed to approve is not decided."
@Injectable()
export class ReturnsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly requestExpiryService: RequestExpiryService,
  ) {}

  async createReturn(dto: CreateReturnDto, returnedBy: string) {
    // claude_prompt.txt (Task 4): "Call it before any operation whose
    // result depends on it: ... creating a request (before the
    // availability check)." A return has no availability/reservation
    // check of its own, but a stale pending requisition this return's
    // lines might reference should still be expired first, consistent
    // with every other entry point.
    await this.requestExpiryService.expireStaleRequests();

    try {
      return await this.dataSource.transaction(async (manager) => {
        const returnsRepo = manager.getRepository(Return);
        const linesRepo = manager.getRepository(ReturnLine);

        const ret = await returnsRepo.save(
          returnsRepo.create({
            returnedBy,
            status: ReturnStatus.PENDING,
            evidenceImagePath: dto.evidenceImagePath ?? null,
            // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
            // Implementation (Phase 1)"): same conditional-default
            // pattern as evidenceImagePath immediately above --
            // omitted/null leaves every existing caller's behavior
            // unchanged. returnedBy (above) is the only identity field
            // on this entity and is never set from dto.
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
                // claude_prompt.txt ("v232 -- Phase 1 Verification +
                // Phase 2 Backend Workflow Implementation"), Part 2.1:
                // omitted condition defaults to 'good' here (not just
                // at the database-column level) so the value this
                // method persists is never ambiguous between "caller
                // didn't send it" and "database default kicked in" --
                // both mean the same thing, made explicit here.
                condition: lineDto.condition ?? ReturnLineCondition.GOOD,
                remark: lineDto.remark ?? null,
              }),
            ),
          );
        }

        return { return: ret, lines };
      });
    } catch (error) {
      rethrowDbError(error);
    }
  }

  // claude_prompt.txt ("Round 7"), Task 7: same as RequisitionsService's
  // own attachNames() -- returnedByName/reviewedByName from core.users,
  // read-only.
  private async attachNames(returns: Return[]): Promise<Return[]> {
    const manager = this.dataSource.manager;
    await attachUserNames(manager, returns, (r) => r.returnedBy, (r, name) => (r.returnedByName = name));
    await attachUserNames(manager, returns, (r) => r.reviewedBy, (r, name) => (r.reviewedByName = name));
    return returns;
  }

  async findAll(): Promise<Return[]> {
    await this.requestExpiryService.expireStaleRequests();
    const returns = await this.dataSource.getRepository(Return).find({ order: { createdAt: 'DESC' } });
    return this.attachNames(returns);
  }

  async findOne(id: string): Promise<Return & { lines: ReturnLine[] }> {
    await this.requestExpiryService.expireStaleRequests();
    const ret = await this.dataSource.getRepository(Return).findOne({ where: { id } });
    if (!ret) throw new NotFoundException(`Return ${id} not found`);
    await this.attachNames([ret]);
    const lines = await this.dataSource.getRepository(ReturnLine).find({ where: { returnId: id } });
    return { ...ret, lines };
  }

  // claude_prompt.txt ("Round 4: Approval routes"): "Run the existing
  // expiry-on-read function before approving, as in the other read
  // paths."
  async approveReturn(id: string, reviewedBy: string): Promise<Return> {
    await this.requestExpiryService.expireStaleRequests();
    const repo = this.dataSource.getRepository(Return);
    const ret = await repo.findOne({ where: { id } });
    if (!ret) throw new NotFoundException(`Return ${id} not found`);
    if (ret.status !== ReturnStatus.PENDING) {
      throw new BadRequestException('Only a pending return can be approved');
    }
    ret.status = ReturnStatus.APPROVED;
    ret.reviewedBy = reviewedBy;
    ret.reviewedAt = new Date();
    try {
      // inventory.returns_on_status_change (database trigger) does the
      // real work on this same UPDATE: rejects if now() is past
      // expires_at, enforces the part's return policy and cumulative
      // quantity, posts the stock_ledger 'return' rows -- not duplicated
      // here.
      return await repo.save(ret);
    } catch (error) {
      rethrowDbError(error);
    }
  }

  // No expiry-flip call here -- only ordered "before approving" (same
  // reasoning as rejectRequisition()).
  async rejectReturn(id: string, reviewedBy: string): Promise<Return> {
    const repo = this.dataSource.getRepository(Return);
    const ret = await repo.findOne({ where: { id } });
    if (!ret) throw new NotFoundException(`Return ${id} not found`);
    if (ret.status !== ReturnStatus.PENDING) {
      throw new BadRequestException('Only a pending return can be rejected');
    }
    ret.status = ReturnStatus.REJECTED;
    ret.reviewedBy = reviewedBy;
    ret.reviewedAt = new Date();
    try {
      return await repo.save(ret);
    } catch (error) {
      rethrowDbError(error);
    }
  }
}
