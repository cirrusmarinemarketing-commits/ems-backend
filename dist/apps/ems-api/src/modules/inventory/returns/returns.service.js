"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReturnsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const return_entity_1 = require("./entities/return.entity");
const return_line_entity_1 = require("./entities/return-line.entity");
const db_error_util_1 = require("../../../common/db-error.util");
const request_expiry_service_1 = require("../request-expiry/request-expiry.service");
const attach_user_name_util_1 = require("../../../common/attach-user-name.util");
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
let ReturnsService = class ReturnsService {
    constructor(dataSource, requestExpiryService) {
        this.dataSource = dataSource;
        this.requestExpiryService = requestExpiryService;
    }
    async createReturn(dto, returnedBy) {
        // claude_prompt.txt (Task 4): "Call it before any operation whose
        // result depends on it: ... creating a request (before the
        // availability check)." A return has no availability/reservation
        // check of its own, but a stale pending requisition this return's
        // lines might reference should still be expired first, consistent
        // with every other entry point.
        await this.requestExpiryService.expireStaleRequests();
        try {
            return await this.dataSource.transaction(async (manager) => {
                const returnsRepo = manager.getRepository(return_entity_1.Return);
                const linesRepo = manager.getRepository(return_line_entity_1.ReturnLine);
                const ret = await returnsRepo.save(returnsRepo.create({
                    returnedBy,
                    status: return_entity_1.ReturnStatus.PENDING,
                    evidenceImagePath: dto.evidenceImagePath ?? null,
                }));
                const lines = [];
                for (const lineDto of dto.lines) {
                    lines.push(await linesRepo.save(linesRepo.create({
                        returnId: ret.id,
                        requisitionLineId: lineDto.requisitionLineId,
                        quantity: lineDto.quantity.toString(),
                    })));
                }
                return { return: ret, lines };
            });
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    // claude_prompt.txt ("Round 7"), Task 7: same as RequisitionsService's
    // own attachNames() -- returnedByName/reviewedByName from core.users,
    // read-only.
    async attachNames(returns) {
        const manager = this.dataSource.manager;
        await (0, attach_user_name_util_1.attachUserNames)(manager, returns, (r) => r.returnedBy, (r, name) => (r.returnedByName = name));
        await (0, attach_user_name_util_1.attachUserNames)(manager, returns, (r) => r.reviewedBy, (r, name) => (r.reviewedByName = name));
        return returns;
    }
    async findAll() {
        await this.requestExpiryService.expireStaleRequests();
        const returns = await this.dataSource.getRepository(return_entity_1.Return).find({ order: { createdAt: 'DESC' } });
        return this.attachNames(returns);
    }
    async findOne(id) {
        await this.requestExpiryService.expireStaleRequests();
        const ret = await this.dataSource.getRepository(return_entity_1.Return).findOne({ where: { id } });
        if (!ret)
            throw new common_1.NotFoundException(`Return ${id} not found`);
        await this.attachNames([ret]);
        const lines = await this.dataSource.getRepository(return_line_entity_1.ReturnLine).find({ where: { returnId: id } });
        return { ...ret, lines };
    }
    // claude_prompt.txt ("Round 4: Approval routes"): "Run the existing
    // expiry-on-read function before approving, as in the other read
    // paths."
    async approveReturn(id, reviewedBy) {
        await this.requestExpiryService.expireStaleRequests();
        const repo = this.dataSource.getRepository(return_entity_1.Return);
        const ret = await repo.findOne({ where: { id } });
        if (!ret)
            throw new common_1.NotFoundException(`Return ${id} not found`);
        if (ret.status !== return_entity_1.ReturnStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending return can be approved');
        }
        ret.status = return_entity_1.ReturnStatus.APPROVED;
        ret.reviewedBy = reviewedBy;
        ret.reviewedAt = new Date();
        try {
            // inventory.returns_on_status_change (database trigger) does the
            // real work on this same UPDATE: rejects if now() is past
            // expires_at, enforces the part's return policy and cumulative
            // quantity, posts the stock_ledger 'return' rows -- not duplicated
            // here.
            return await repo.save(ret);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    // No expiry-flip call here -- only ordered "before approving" (same
    // reasoning as rejectRequisition()).
    async rejectReturn(id, reviewedBy) {
        const repo = this.dataSource.getRepository(return_entity_1.Return);
        const ret = await repo.findOne({ where: { id } });
        if (!ret)
            throw new common_1.NotFoundException(`Return ${id} not found`);
        if (ret.status !== return_entity_1.ReturnStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending return can be rejected');
        }
        ret.status = return_entity_1.ReturnStatus.REJECTED;
        ret.reviewedBy = reviewedBy;
        ret.reviewedAt = new Date();
        try {
            return await repo.save(ret);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
};
exports.ReturnsService = ReturnsService;
exports.ReturnsService = ReturnsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        request_expiry_service_1.RequestExpiryService])
], ReturnsService);
