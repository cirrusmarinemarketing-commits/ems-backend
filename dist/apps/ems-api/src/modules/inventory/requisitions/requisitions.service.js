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
exports.RequisitionsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const inventory_item_entity_1 = require("../items/entities/inventory-item.entity");
const requisition_entity_1 = require("./entities/requisition.entity");
const requisition_line_entity_1 = require("./entities/requisition-line.entity");
const db_error_util_1 = require("../../../common/db-error.util");
const request_expiry_service_1 = require("../request-expiry/request-expiry.service");
const attach_user_name_util_1 = require("../../../common/attach-user-name.util");
// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: rewritten against the Round 1 schema. No draft/
// submit/issue stages -- create() reserves stock immediately (FIFO, via
// the requisition_lines insert trigger; the insert itself fails with a
// clean error if there isn't enough available stock, caught below).
// approveRequisition()/rejectRequisition() exist here as plain business
// logic (the database trigger does the real work -- expiry check, ledger
// posting, reservation release/consumption) but are deliberately not
// wired to any controller route yet: claude_prompt.txt says "Stop and
// ask me before writing the approval permission check" -- which
// permission or role gates approval is still undecided. These methods
// are ready to call once that decision is made and a route is added.
//
// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 4: "Apply this to requisitions (already built)
// as well as returns and sales." expireStaleRequests() is now called at
// the top of createRequisition() (before the availability check),
// findAll(), and findOne().
//
// claude_prompt.txt ("Round 4: Approval routes"): approveRequisition()/
// rejectRequisition() are now wired to real routes (see
// requisitions.controller.ts) -- "the approval routes are protected only
// by the app's existing authentication... no permission check of any
// kind." Neither method's own authorization logic changed.
let RequisitionsService = class RequisitionsService {
    constructor(dataSource, requestExpiryService) {
        this.dataSource = dataSource;
        this.requestExpiryService = requestExpiryService;
    }
    async createRequisition(dto, requestedBy) {
        await this.requestExpiryService.expireStaleRequests();
        try {
            return await this.dataSource.transaction(async (manager) => {
                const itemsRepo = manager.getRepository(inventory_item_entity_1.InventoryItem);
                const requisitionsRepo = manager.getRepository(requisition_entity_1.Requisition);
                const linesRepo = manager.getRepository(requisition_line_entity_1.RequisitionLine);
                const requisition = await requisitionsRepo.save(requisitionsRepo.create({
                    requestedBy,
                    status: requisition_entity_1.RequisitionStatus.PENDING,
                    evidenceImagePath: dto.evidenceImagePath ?? null,
                }));
                const lines = [];
                for (const lineDto of dto.lines) {
                    const part = await itemsRepo.findOne({ where: { id: lineDto.partId } });
                    if (!part)
                        throw new common_1.NotFoundException(`Part ${lineDto.partId} not found`);
                    lines.push(await linesRepo.save(linesRepo.create({
                        requisitionId: requisition.id,
                        partId: lineDto.partId,
                        quantity: lineDto.quantity.toString(),
                        // claude_prompt.txt (Round 1): "Snapshot the per-unit
                        // price on each line at request time, using the current
                        // master price."
                        unitPriceSnapshot: part.unitPrice,
                    })));
                }
                return { requisition, lines };
            });
        }
        catch (error) {
            if (error instanceof common_1.NotFoundException)
                throw error;
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    // claude_prompt.txt ("Round 7"), Task 7: "add the minimal read-only
    // change on the backend so they also return the person's name (look it
    // up from the existing users data, read-only)." requestedBy/reviewedBy
    // were raw ids with no name anywhere in the response -- attachUserNames
    // (already used elsewhere in this codebase, e.g. expense-claims) fills
    // requestedByName/reviewedByName from core.users, read-only, nothing
    // else changed.
    async attachNames(requisitions) {
        const manager = this.dataSource.manager;
        await (0, attach_user_name_util_1.attachUserNames)(manager, requisitions, (r) => r.requestedBy, (r, name) => (r.requestedByName = name));
        await (0, attach_user_name_util_1.attachUserNames)(manager, requisitions, (r) => r.reviewedBy, (r, name) => (r.reviewedByName = name));
        return requisitions;
    }
    async findAll() {
        await this.requestExpiryService.expireStaleRequests();
        const requisitions = await this.dataSource.getRepository(requisition_entity_1.Requisition).find({ order: { createdAt: 'DESC' } });
        return this.attachNames(requisitions);
    }
    async findOne(id) {
        await this.requestExpiryService.expireStaleRequests();
        const requisition = await this.dataSource.getRepository(requisition_entity_1.Requisition).findOne({ where: { id } });
        if (!requisition)
            throw new common_1.NotFoundException(`Requisition ${id} not found`);
        await this.attachNames([requisition]);
        const lines = await this.dataSource.getRepository(requisition_line_entity_1.RequisitionLine).find({ where: { requisitionId: id } });
        return { ...requisition, lines };
    }
    // claude_prompt.txt ("Round 4: Approval routes"): now wired to
    // POST /inventory/requisitions/:id/approve (RequisitionsController).
    // "Run the existing expiry-on-read function before approving, as in
    // the other read paths."
    async approveRequisition(id, reviewedBy) {
        await this.requestExpiryService.expireStaleRequests();
        const repo = this.dataSource.getRepository(requisition_entity_1.Requisition);
        const requisition = await repo.findOne({ where: { id } });
        if (!requisition)
            throw new common_1.NotFoundException(`Requisition ${id} not found`);
        if (requisition.status !== requisition_entity_1.RequisitionStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending requisition can be approved');
        }
        requisition.status = requisition_entity_1.RequisitionStatus.APPROVED;
        requisition.reviewedBy = reviewedBy;
        requisition.reviewedAt = new Date();
        try {
            // inventory.requisitions_on_status_change (database trigger) does
            // the real work on this same UPDATE: rejects if now() is past
            // expires_at, posts the stock_ledger rows, flips the consumed
            // reservations -- all enforced there, not duplicated here.
            return await repo.save(requisition);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
    // claude_prompt.txt ("Round 4: Approval routes"): now wired to
    // POST /inventory/requisitions/:id/reject. No expiry-flip call here --
    // only ordered "before approving," and rejecting a stale-but-still-
    // pending row is harmless either way (the trigger's reservation
    // release on 'rejected' doesn't depend on expiry having run first).
    async rejectRequisition(id, reviewedBy) {
        const repo = this.dataSource.getRepository(requisition_entity_1.Requisition);
        const requisition = await repo.findOne({ where: { id } });
        if (!requisition)
            throw new common_1.NotFoundException(`Requisition ${id} not found`);
        if (requisition.status !== requisition_entity_1.RequisitionStatus.PENDING) {
            throw new common_1.BadRequestException('Only a pending requisition can be rejected');
        }
        requisition.status = requisition_entity_1.RequisitionStatus.REJECTED;
        requisition.reviewedBy = reviewedBy;
        requisition.reviewedAt = new Date();
        try {
            // inventory.requisitions_on_status_change releases the active
            // reservations on this same UPDATE.
            return await repo.save(requisition);
        }
        catch (error) {
            (0, db_error_util_1.rethrowDbError)(error);
        }
    }
};
exports.RequisitionsService = RequisitionsService;
exports.RequisitionsService = RequisitionsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.DataSource,
        request_expiry_service_1.RequestExpiryService])
], RequisitionsService);
