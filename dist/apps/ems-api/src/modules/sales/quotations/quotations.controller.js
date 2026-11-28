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
exports.QuotationController = void 0;
const common_1 = require("@nestjs/common");
const quotations_service_1 = require("./quotations.service");
const create_quotation_dto_1 = require("./dto/create-quotation.dto");
const update_quotation_dto_1 = require("./dto/update-quotation.dto");
const update_quotation_status_dto_1 = require("./dto/update-quotation-status.dto");
const jwt_auth_guard_1 = require("../../auth/guards/jwt-auth.guard");
const permission_guard_1 = require("../../auth/guards/permission.guard");
const require_permission_decorator_1 = require("../../auth/decorators/require-permission.decorator");
const current_user_decorator_1 = require("../../auth/decorators/current-user.decorator");
const user_entity_1 = require("../../user-access/entities/user.entity");
const quotation_error_filter_1 = require("./quotation-error.filter");
const UUID_PARAM = ':id';
// Phase 3: scoped here only (not app.useGlobalFilters) -- see
// quotation-error.filter.ts's own comment for why and what it changes.
let QuotationController = class QuotationController {
    constructor(service) {
        this.service = service;
    }
    // Phase 1: list parity with the reference (quotations/backend,
    // routes/quotations.js) -- replaces the old generic entity-array
    // response. Grepped `ems-frontend`/`inventory_sys` first: nothing in
    // either repo calls `sales/quotations` today, so there is no other
    // consumer of the old shape to preserve (v141-era check re-confirmed
    // this round). `?status=` is accepted (the reference supports it) even
    // though the real frontend never sends it (v139).
    findAll(status) {
        return this.service.findAllList(status);
    }
    // Static path -- must come before the dynamic `:id` route below, or
    // `:id` would swallow `/items` as id="items" (same consideration
    // ProjectsController's own `:id` route documents).
    findItemsForPicker() {
        return this.service.findItemsForPicker();
    }
    // Quotations client picker -- same static-path-before-:id reasoning as
    // `items` above. Gated by `sales.read` (not `crm.read`), per the task's
    // own decision: a quotations user shouldn't need a second permission just
    // to pick who they're quoting.
    findClientsForPicker() {
        return this.service.findClientsForPicker();
    }
    // Phase 1: composed detail parity with the reference. 404 body is
    // deliberately the reference's exact shape (`{"error":"Quotation not
    // found"}`, no `statusCode`/generic `error` wrapper) -- passing a plain
    // object (not a string) to NotFoundException makes Nest use it as the
    // response body verbatim. A malformed id is intentionally NOT
    // pre-validated here (no ParseUUIDPipe, matching how this controller's
    // other :id routes already work) -- it reaches the DB and comes back as
    // a clean 400 via the global PostgresExceptionFilter, which is better
    // than the reference's own raw-500 behavior on the same input, not a
    // regression to preserve.
    async findOne(id) {
        const record = await this.service.findOneDetailed(id);
        if (!record)
            throw new common_1.NotFoundException({ error: 'Quotation not found' });
        return record;
    }
    // Phase 2: create parity with the reference. `createdBy` is the
    // authenticated user's id (not `DEFAULT_USER_ID`, a deliberate
    // difference the reference itself can't make since it has no auth).
    create(dto, user) {
        return this.service.create(dto, user.id);
    }
    // Phase 7: edit in place -- same id, same number, status/sent_at/
    // accepted_at/created_by/created_at all untouched (the service -- not
    // this route -- is what actually preserves them, by SELECTing them back
    // out and never writing to those columns). Declared before the generic
    // `:id` PATCH below for the same readability reason the status route is
    // -- a different HTTP method on the same path segment can never be
    // confused by Nest's router either way.
    //
    // claude_prompt.txt ("v186 -- Quotation Authorization & Editing Workflow
    // Refactor"): no static `@RequirePermission` here anymore -- Draft
    // editing is authorized by quotation access-scope only (no
    // sales.update/sales.revise requirement), while every non-Draft status
    // is immutable through this route regardless of permission. Both of
    // those depend on the quotation's current status, which only the
    // service knows (same reasoning updateStatus() below already documents
    // for its own dynamic sales.update/sales.approve choice) -- so, as with
    // that route, PermissionGuard is dropped too (it would no-op anyway with
    // no decorator present) and the decision moves into the service, inside
    // the same row-locked transaction that revalidates status immediately
    // before writing.
    replace(id, dto, user) {
        return this.service.replace(id, dto, user.id);
    }
    // Phase 3: status parity with the reference's PATCH /:id/status.
    // Declared before the generic `:id` PATCH below for readability (not
    // strictly required for correct routing -- `/:id/status` has one more
    // path segment than `/:id`, so Nest can never confuse the two -- but it
    // matches the task's own ordering guidance and keeps the more specific
    // route visually first).
    //
    // Implement -- Quotation Permissions & Accepted Immutability: no
    // `@RequirePermission` here anymore -- a transition to `accepted`
    // requires `sales.approve`, every other transition requires
    // `sales.update`, and which one applies depends on the requested target
    // (decided inside the service, which also knows the quotation's current
    // status). A static decorator can only ever check one fixed code, so it
    // would either block a sales.approve-only caller from approving or let a
    // sales.update-only caller approve -- both wrong. With no decorator
    // present, PermissionGuard's `if (!required) return true` makes it a
    // no-op for this one route; JwtAuthGuard still runs, so the request is
    // authenticated but not yet authorized when it reaches the service.
    async updateStatus(id, dto, user) {
        const result = await this.service.updateStatus(id, dto.status, user.id);
        if (!result)
            throw new common_1.NotFoundException({ error: 'Quotation not found' });
        return { quotation: result };
    }
    // claude_prompt.txt ("v186"): same reasoning as replace() above -- no
    // static permission decorator; authorization depends on the
    // quotation's current status, decided inside service.update()'s
    // row-locked transaction.
    async update(id, dto, user) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`Quotation ${id} not found`);
        return this.service.update(id, dto, user.id);
    }
    // claude_prompt.txt ("v186"): Revision creation -- a Draft can be edited
    // directly (the two routes above), but every non-Draft quotation can
    // only be changed by creating a brand-new Draft Revision here. Gated by
    // `sales.revise` exclusively (never sales.update) inside the service,
    // alongside the same quotation access-scope check every other route
    // uses -- see QuotationService.createRevision for the full authorization
    // and copy logic. No request body: driven entirely by the source id and
    // the authenticated caller.
    createRevision(id, user) {
        return this.service.createRevision(id, user.id);
    }
    async remove(id) {
        const existing = await this.service.findOne(id);
        if (!existing)
            throw new common_1.NotFoundException(`Quotation ${id} not found`);
        await this.service.remove(id);
    }
};
exports.QuotationController = QuotationController;
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.read'),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], QuotationController.prototype, "findAll", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.read'),
    (0, common_1.Get)('items'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], QuotationController.prototype, "findItemsForPicker", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.read'),
    (0, common_1.Get)('clients'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], QuotationController.prototype, "findClientsForPicker", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.read'),
    (0, common_1.Get)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], QuotationController.prototype, "findOne", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.create'),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_quotation_dto_1.CreateQuotationDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], QuotationController.prototype, "create", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Put)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, create_quotation_dto_1.CreateQuotationDto, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], QuotationController.prototype, "replace", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Patch)(`${UUID_PARAM}/status`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_quotation_status_dto_1.UpdateQuotationStatusDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], QuotationController.prototype, "updateStatus", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Patch)(UUID_PARAM),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_quotation_dto_1.UpdateQuotationDto, user_entity_1.User]),
    __metadata("design:returntype", Promise)
], QuotationController.prototype, "update", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    (0, common_1.Post)(`${UUID_PARAM}/revisions`),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, user_entity_1.User]),
    __metadata("design:returntype", void 0)
], QuotationController.prototype, "createRevision", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, permission_guard_1.PermissionGuard),
    (0, require_permission_decorator_1.RequirePermission)('sales.delete'),
    (0, common_1.Delete)(UUID_PARAM),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], QuotationController.prototype, "remove", null);
exports.QuotationController = QuotationController = __decorate([
    (0, common_1.UseFilters)(quotation_error_filter_1.QuotationErrorFilter),
    (0, common_1.Controller)('sales/quotations'),
    __metadata("design:paramtypes", [quotations_service_1.QuotationService])
], QuotationController);
