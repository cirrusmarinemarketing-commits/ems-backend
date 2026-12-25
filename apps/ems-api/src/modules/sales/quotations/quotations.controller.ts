import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Put, Query, UseFilters, UseGuards } from '@nestjs/common';
import { QuotationService } from './quotations.service';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';
import { UpdateQuotationStatusDto } from './dto/update-quotation-status.dto';
import { UpdatePaymentStatusDto, UpdateWorkStatusDto } from './dto/update-quotation-progress.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';
import { QuotationErrorFilter } from './quotation-error.filter';

const UUID_PARAM = ':id';

// Phase 3: scoped here only (not app.useGlobalFilters) -- see
// quotation-error.filter.ts's own comment for why and what it changes.
@UseFilters(QuotationErrorFilter)
@Controller('sales/quotations')
export class QuotationController {
  constructor(private readonly service: QuotationService) {}

  // Phase 1: list parity with the reference (quotations/backend,
  // routes/quotations.js) -- replaces the old generic entity-array
  // response. Grepped `ems-frontend`/`inventory_sys` first: nothing in
  // either repo calls `sales/quotations` today, so there is no other
  // consumer of the old shape to preserve (v141-era check re-confirmed
  // this round). `?status=` is accepted (the reference supports it) even
  // though the real frontend never sends it (v139).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.read')
  @Get()
  findAll(@Query('status') status?: string) {
    return this.service.findAllList(status);
  }

  // Static path -- must come before the dynamic `:id` route below, or
  // `:id` would swallow `/items` as id="items" (same consideration
  // ProjectsController's own `:id` route documents).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.read')
  @Get('items')
  findItemsForPicker() {
    return this.service.findItemsForPicker();
  }

  // Quotations client picker -- same static-path-before-:id reasoning as
  // `items` above. Gated by `sales.read` (not `crm.read`), per the task's
  // own decision: a quotations user shouldn't need a second permission just
  // to pick who they're quoting.
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.read')
  @Get('clients')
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
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOneDetailed(id);
    if (!record) throw new NotFoundException({ error: 'Quotation not found' });
    return record;
  }

  // Phase 2: create parity with the reference. `createdBy` is the
  // authenticated user's id (not `DEFAULT_USER_ID`, a deliberate
  // difference the reference itself can't make since it has no auth).
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.create')
  @Post()
  create(@Body() dto: CreateQuotationDto, @CurrentUser() user: User) {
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
  @UseGuards(JwtAuthGuard)
  @Put(UUID_PARAM)
  replace(@Param('id') id: string, @Body() dto: CreateQuotationDto, @CurrentUser() user: User) {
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
  @UseGuards(JwtAuthGuard)
  @Patch(`${UUID_PARAM}/status`)
  async updateStatus(@Param('id') id: string, @Body() dto: UpdateQuotationStatusDto, @CurrentUser() user: User) {
    const result = await this.service.updateStatus(id, dto.status, user.id);
    if (!result) throw new NotFoundException({ error: 'Quotation not found' });
    return { quotation: result };
  }

  // Payment status of an accepted quotation (PAYMENT_WORK_STATUS_SPEC §3.2)
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.payment')
  @Patch(`${UUID_PARAM}/payment-status`)
  async updatePaymentStatus(@Param('id') id: string, @Body() dto: UpdatePaymentStatusDto, @CurrentUser() user: User) {
    const result = await this.service.updatePaymentStatus(id, dto.paymentStatus, user.id);
    if (!result) throw new NotFoundException({ error: 'Quotation not found' });
    return { quotation: result };
  }

  // Completes or cancels the job of an accepted quotation (PAYMENT_WORK_STATUS_SPEC §3.2)
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.fulfill')
  @Patch(`${UUID_PARAM}/work-status`)
  async updateWorkStatus(@Param('id') id: string, @Body() dto: UpdateWorkStatusDto, @CurrentUser() user: User) {
    const result = await this.service.updateWorkStatus(id, dto.workStatus, dto.reason, user.id);
    if (!result) throw new NotFoundException({ error: 'Quotation not found' });
    return { quotation: result };
  }

  // claude_prompt.txt ("v186"): same reasoning as replace() above -- no
  // static permission decorator; authorization depends on the
  // quotation's current status, decided inside service.update()'s
  // row-locked transaction.
  @UseGuards(JwtAuthGuard)
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateQuotationDto, @CurrentUser() user: User) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Quotation ${id} not found`);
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
  @UseGuards(JwtAuthGuard)
  @Post(`${UUID_PARAM}/revisions`)
  createRevision(@Param('id') id: string, @CurrentUser() user: User) {
    return this.service.createRevision(id, user.id);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('sales.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`Quotation ${id} not found`);
    await this.service.remove(id);
  }
}
