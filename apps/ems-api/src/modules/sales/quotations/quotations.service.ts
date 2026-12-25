import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Quotation } from './entities/quotation.entity';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';
import { rethrowDbError } from '../../../common/db-error.util';
import { generateQuotationNumber, renumberForCompany } from './quotation-number.util';
import { addOneMonth, bangkokToday, computeQuotationFields, isUuidLike, type BuiltGroup } from './quotation-build.util';
import {
  hasPricedCtlCostInPayload,
  hasQuotationPart,
  PART_OR_LABOUR_REQUIRED_ERROR,
} from './quotation-validation.util';
import { PermissionsService } from '../../auth/permissions.service';

// Payment / work status of an accepted quotation (PAYMENT_WORK_STATUS_SPEC.md)
const PAYMENT_STATUSES = ['unpaid', 'deposit_paid', 'paid_in_full'];
const CANCEL_REASON_MAX_LENGTH = 500;
const updaterName = (alias: string) =>
  `COALESCE(NULLIF(CONCAT_WS(' ', NULLIF(TRIM(${alias}p.first_name), ''), NULLIF(TRIM(${alias}p.last_name), '')), ''), ${alias}p.nickname, ${alias}.name)`;
const PROGRESS_COLUMNS = `q.payment_status AS "paymentStatus", q.payment_status_updated_at AS "paymentStatusUpdatedAt",
              ${updaterName('pu')} AS "paymentStatusUpdatedByName",
              q.work_status AS "workStatus", q.work_status_updated_at AS "workStatusUpdatedAt",
              ${updaterName('wu')} AS "workStatusUpdatedByName", q.cancel_reason AS "cancelReason"`;
const PROGRESS_JOINS = `LEFT JOIN core.users pu ON pu.id = q.payment_status_updated_by
       LEFT JOIN core.user_profiles pup ON pup.user_id = pu.id
       LEFT JOIN core.users wu ON wu.id = q.work_status_updated_by
       LEFT JOIN core.user_profiles wup ON wup.user_id = wu.id`;

export type QuotationProgress = {
  id: string;
  number: string;
  status: string;
  paymentStatus: string | null;
  paymentStatusUpdatedAt: Date | null;
  paymentStatusUpdatedByName: string | null;
  workStatus: string | null;
  workStatusUpdatedAt: Date | null;
  workStatusUpdatedByName: string | null;
  cancelReason: string | null;
};

@Injectable()
export class QuotationService {
  constructor(
    @InjectRepository(Quotation)
    private readonly quotationRepository: Repository<Quotation>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly permissionsService: PermissionsService,
  ) { }

  private assertQuotationHasPartOrLabour(hasPart: boolean, hasLabour: boolean): void {
    if (!hasPart && !hasLabour) {
      throw new BadRequestException({ error: PART_OR_LABOUR_REQUIRED_ERROR });
    }
  }

  // claude_prompt.txt ("Link Quotations to Vessel + Project-of-that-Vessel"):
  // shared by create()/replace()/update() -- every write path where vesselId
  // or projectId can change. Runs against whichever query-capable object the
  // caller is already inside a transaction with (QueryRunner or
  // EntityManager both expose the same `.query()` shape), so this reads
  // the same not-yet-committed data the write itself will use. Only
  // validates a field that is actually present (isUuidLike(undefined) is
  // false) -- mirrors the existing `isUuidLike(dto.projectId) ? ... : null`
  // idiom elsewhere in this file, so an absent/malformed field is still
  // silently coerced to null downstream, not rejected here.
  private async validateVesselProjectPair(
    runner: { query: (sql: string, params?: unknown[]) => Promise<any[]> },
    vesselId: string | undefined,
    projectId: string | undefined,
  ): Promise<void> {
    if (isUuidLike(vesselId)) {
      const vessels: { id: string }[] = await runner.query(
        `SELECT id FROM projects.vessels WHERE id = $1`,
        [vesselId],
      );
      if (!vessels[0]) {
        throw new BadRequestException({ error: 'vesselId does not refer to an existing vessel' });
      }
    }

    if (isUuidLike(projectId)) {
      if (!isUuidLike(vesselId)) {
        throw new BadRequestException({ error: 'vesselId is required when projectId is provided' });
      }
      const projects: { vessel_id: string | null }[] = await runner.query(
        `SELECT vessel_id FROM projects.projects WHERE id = $1`,
        [projectId],
      );
      if (!projects[0]) {
        throw new BadRequestException({ error: 'projectId does not refer to an existing project' });
      }
      if (projects[0].vessel_id !== vesselId) {
        throw new BadRequestException({ error: 'projectId does not belong to the selected vesselId' });
      }
    }
  }

  // claude_prompt.txt ("CHANGE 1: Link the supplier of an external group
  // to procurement.suppliers by id"), items 3 and 4, shared by
  // create()/replace()/createRevision(). `existingGroup` is the group's
  // own pre-delete row from sales.quotation_external_groups for THIS
  // quotation (undefined when there is no such row -- either create(),
  // where every group is necessarily brand new, or a group added during
  // this same edit in replace() that has no existing counterpart).
  //
  // Rule, exactly as specified:
  // - `g.supplierId` present -> validate the supplier exists, return its
  //   id and its CURRENT name (the snapshot) -- regardless of whether the
  //   group is new or existing. This is also how "choosing a supplier on
  //   a NULL-supplier_id group sets both supplier_id and source_name"
  //   (item 4) actually happens: there is no separate code path for it,
  //   it is just this same branch running against an `existingGroup`.
  // - `g.supplierId` absent AND `existingGroup` present -> keep whatever
  //   that row already had, unchanged. Deliberately not narrowed to only
  //   "existingGroup.supplier_id is NULL" (the one case the task states
  //   explicitly): the same carry-forward is correct whenever supplierId
  //   is simply not being changed this save, so an edit that touches
  //   other fields on an ALREADY-linked group never silently drops its
  //   existing link either.
  // - `g.supplierId` absent AND no `existingGroup` -> a brand-new group
  //   with no supplier chosen; rejected (item 4's first sentence).
  private async resolveGroupSupplier(
    runner: { query: (sql: string, params?: unknown[]) => Promise<any[]> },
    g: Pick<BuiltGroup, 'supplierId' | 'sourceName'>,
    existingGroup: { supplier_id: string | null; source_name: string } | undefined,
  ): Promise<{ supplierId: string | null; sourceName: string }> {
    if (g.supplierId) {
      const suppliers: { name: string }[] = await runner.query(
        `SELECT name FROM procurement.suppliers WHERE id = $1`,
        [g.supplierId],
      );
      if (!suppliers[0]) {
        throw new BadRequestException({ error: `Supplier ${g.supplierId} not found` });
      }
      return { supplierId: g.supplierId, sourceName: suppliers[0].name };
    }
    if (existingGroup) {
      return { supplierId: existingGroup.supplier_id, sourceName: existingGroup.source_name };
    }
    throw new BadRequestException({ error: 'supplierId is required when creating a new external group' });
  }

  findAll(): Promise<Quotation[]> {
    return this.quotationRepository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<Quotation | null> {
    return this.quotationRepository.findOne({ where: { id } });
  }

  async findAllList(status?: string): Promise<Record<string, unknown>[]> {
    return this.dataSource.query(
      `SELECT q.id, q.number, q.status, q.issue_date::text AS "issueDate", q.valid_until::text AS "validUntil",
              q.parts_subtotal AS "partsSubtotal", q.shipping_total AS "shippingTotal",
              q.import_tax_total AS "importTaxTotal", q.ctl_total AS "ctlTotal",
              q.subtotal, q.discount_amount AS "discountAmount", q.tax_amount AS "taxAmount",
              q.total, q.currency, q.client_id AS "clientId", COALESCE(q.customer_name, c.name) AS "customerName",
              c.company_name AS "customerCompany", q.project_id AS "projectId",
              p.name AS "projectName", q.vessel_id AS "vesselId", v.name AS "vesselName", q.description,
              q.created_at AS "createdAt", q.updated_at AS "updatedAt",
              q.location,q.company_id,
              NULLIF(
                CONCAT_WS(' ',
                  NULLIF(TRIM(up.first_name), ''),
                  NULLIF(TRIM(up.last_name), '')
                ),
                ''
              ) AS "created_by_name",
              up.nickname AS "created_by_nickname",
              ${PROGRESS_COLUMNS}
       FROM sales.quotations q
       LEFT JOIN crm.clients c ON c.id = q.client_id
       LEFT JOIN projects.projects p ON p.id = q.project_id
       LEFT JOIN projects.vessels v ON v.id = q.vessel_id
       LEFT JOIN core.users u ON u.id = q.created_by
       LEFT JOIN core.user_profiles up ON up.user_id = u.id
       ${PROGRESS_JOINS}
       WHERE ($1::text IS NULL OR q.status::text = $1)
       ORDER BY q.issue_date DESC, q.created_at DESC
       LIMIT 200`,
      [status ?? null],
    );
  }

  async findOneDetailed(id: string): Promise<Record<string, unknown> | null> {
    const header = await this.dataSource.query(
      `SELECT *, issue_date::text AS issue_date, valid_until::text AS valid_until
       FROM sales.quotations WHERE id = $1`,
      [id],
    );
    const quotation = header[0];
    if (!quotation) return null;

    const [groups, lines, client, project, vessel] = await Promise.all([

      this.dataSource.query(
        `SELECT *,
          exchange_rate_date::text AS exchange_rate_date,
          buffer_percent AS "bufferPercent",
          actual_exchange_rate::float8 AS "actualExchangeRate"
          FROM sales.quotation_external_groups
          WHERE quotation_id = $1
          ORDER BY sort_order, created_at`,
        [id],
      ),
      this.dataSource.query(
        `SELECT * FROM sales.quotation_lines WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
        [id],
      ),
      this.dataSource.query(
        `SELECT id, name, company_name, email, phone, address, city, country FROM crm.clients WHERE id = $1`,
        [quotation.client_id],
      ),
      this.dataSource.query(
        `SELECT id, name, description, status, priority, color, start_date::text AS start_date, due_date::text AS due_date, budget, client_id
         FROM projects.projects WHERE id = $1`,
        [quotation.project_id],
      ),
      // claude_prompt.txt ("Link Quotations to Vessel + Project-of-that-Vessel"):
      // same composed-detail pattern as `project` above -- Vessel has no
      // equivalent extra fields (see vessel.entity.ts), so only id/name.
      this.dataSource.query(
        `SELECT id, name FROM projects.vessels WHERE id = $1`,
        [quotation.vessel_id],
      ),
    ]);

    const groupIds = groups.map((g: { id: string }) => g.id);
    const parts = groupIds.length
      ? await this.dataSource.query(
        `SELECT * FROM sales.quotation_external_parts WHERE group_id = ANY($1::uuid[]) ORDER BY sort_order, created_at`,
        [groupIds],
      )
      : [];

    return {
      quotation,
      customer: client[0] ?? null,
      project: project[0] ?? null,
      vessel: vessel[0] ?? null,
      externalGroups: groups,
      externalParts: parts,
      lines,
      ctlItems: quotation.ctl_items ?? [],
    };
  }

  // claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
  // design"), Step 1: column names updated to match the Round 1 schema
  // (part_name -> description, part_no -> part_code, unit_sell_price ->
  // unit_price). item_type, barcode, unit_cost, tax_rate, is_active and
  // notes have no equivalent in the new inventory.items shape (dropped in
  // Round 1 per the original design's "Not stored in master" list) and
  // are removed from this query -- there is nothing to rename them to.
  // This necessarily drops the `WHERE i.is_active = true` filter (every
  // item is returned now; there is no more active/inactive concept on
  // inventory.items), and the response no longer includes itemType,
  // barcode, unitCost, taxRate, isActive or notes.
  async findItemsForPicker(): Promise<Record<string, unknown>[]> {
    return this.dataSource.query(`
      SELECT
        i.id, i.description AS "partName", b.name AS brand,
        i.part_code AS "partNo",
        i.unit_price::text AS "unitSellPrice",
        CASE WHEN u.id IS NULL THEN NULL ELSE json_build_object(
          'id', u.id, 'name', u.name, 'abbreviation', u.abbreviation
        ) END AS unit
      FROM inventory.items i
      LEFT JOIN inventory.units u ON u.id = i.unit_id
      LEFT JOIN inventory.brands b ON b.id = i.brand_id
      ORDER BY i.description
    `);
  }
  async findClientsForPicker(): Promise<Record<string, unknown>[]> {
    return this.dataSource.query(`
      SELECT id, name, company_name AS "companyName", email, phone, address, city, country
      FROM crm.clients
      ORDER BY name
      LIMIT 2000
    `);
  }

  async create(dto: CreateQuotationDto, userId: string): Promise<{ id: string; number: string; status: string }> {
    if (!dto.customerName || !dto.customerName.trim()) {
      throw new BadRequestException({ error: 'customerName is required' });
    }
    if (!dto.quotationDate) {
      throw new BadRequestException({ error: 'quotationDate is required' });
    }
    if (dto.clientId && !isUuidLike(dto.clientId)) {
      throw new BadRequestException({ error: 'valid clientId is required' });
    }
    if (!isUuidLike(dto.companyId)) {
      throw new BadRequestException({ error: 'valid companyId is required' });
    }

    const {
      issueDate,
      validUntil,
      ctlItems,
      built,
      partsSubtotal,
      shippingTotal,
      importTaxTotal,
      ctlTotal,
      discountValue,
      discountAmount,
      total,
    } = computeQuotationFields(dto);

    this.assertQuotationHasPartOrLabour(hasQuotationPart(dto), hasPricedCtlCostInPayload(dto));

    // Implement -- Quotation Permissions & Accepted Immutability: always
    // 'draft', never read from the client. `CreateQuotationDto` no longer
    // even has a `status` field (removed, same task) -- the global
    // ValidationPipe's `forbidNonWhitelisted: true` (main.ts) now rejects a
    // request body that still tries to send one, rather than this service
    // silently ignoring it. A caller holding both sales.create and
    // sales.approve still cannot create a quotation already `accepted`;
    // acceptance only ever happens through updateStatus().
    const status = 'draft';
    const queryRunner = this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const companies: { id: string; code: string; is_active: boolean }[] =
        await queryRunner.query(
          `SELECT id, code, is_active
           FROM core.companies
           WHERE id = $1`,
          [dto.companyId],
        );

      const company = companies[0];

      if (!company || !company.is_active) {
        throw new BadRequestException({
          error: 'Company not found or inactive',
        });
      }

      await this.validateVesselProjectPair(queryRunner, dto.vesselId, dto.projectId);

      const number = await generateQuotationNumber(
        queryRunner,
        issueDate,
        company.code,
      );

      const inserted: { id: string }[] = await queryRunner.query(
        `INSERT INTO sales.quotations (
           number, client_id, issue_date, valid_until, status, subtotal,
           discount_type, discount_value, tax_rate, currency, notes, terms,
           project_id, vessel_id, description, location, parts_subtotal, shipping_total, import_tax_total,
           ctl_total, discount_amount, tax_amount, total, ctl_items, external_groups,
           created_by, company_id, sent_at, accepted_at, customer_name
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,
           $24::jsonb,'[]'::jsonb,$25,$26,
           CASE WHEN $5::sales.quotation_status = 'sent' THEN now() ELSE NULL END,
           CASE WHEN $5::sales.quotation_status = 'accepted' THEN now() ELSE NULL END, $27
         )
         RETURNING id`,
        [
          number,
          isUuidLike(dto.clientId) ? dto.clientId : null,
          issueDate,
          validUntil,
          status,
          partsSubtotal,
          'percent',
          discountValue,
          7,
          'THB',
          dto.note || null,
          dto.terms || null,
          isUuidLike(dto.projectId) ? dto.projectId : null,
          isUuidLike(dto.vesselId) ? dto.vesselId : null,
          dto.description || null,
          dto.location || null,
          partsSubtotal,
          shippingTotal,
          importTaxTotal,
          ctlTotal,
          discountAmount,
          0,
          total,
          JSON.stringify(ctlItems),
          userId,
          dto.companyId,
          dto.customerName.trim(),
        ],
      );

      const quotationId = inserted[0].id;
      const groupIdMap: Record<string, string> = {};
      const partIdMap: Record<string, string> = {};

      for (const g of built.groups) {
        // claude_prompt.txt ("CHANGE 1"), item 4's first sentence: every
        // group in create() is necessarily brand new (there is no
        // existing quotation yet), so `existingGroup` is always undefined
        // here -- a supplierId is required for every one of them.
        const { supplierId, sourceName } = await this.resolveGroupSupplier(queryRunner, g, undefined);

        const gRow: { id: string }[] = await queryRunner.query(
          `INSERT INTO sales.quotation_external_groups (
            quotation_id, source_type, source_name, supplier_id, brand, country, currency,
            exchange_rate, buffer_percent, exchange_rate_date,
            shipping_cost, import_tax, estimated_delivery, warranty,
            installation_included, contains_stock_items, purchase_order_id,
            po_number_snapshot, shipment_ref, sort_order, notes,
            shipping_cost_fc, import_tax_percent, transfer_fee, actual_exchange_rate,
            shipping_method
          ) VALUES (
            $1, $2::sales.external_source_type, $3, $4, $5, $6, $7,
            $8, $9, $10, $11, $12, $13, $14, $15, $16,
            $17, $18, $19, $20, $21, $22, $23, $24, $25, $26
          )
          RETURNING id`,

          [
            quotationId, // ใช้ id ใน create()
            g.sourceType,
            sourceName,
            supplierId,
            g.brand || null,
            g.country,
            g.currency,
            g.exchangeRate,
            g.bufferPercent ?? 5.5,
            g.exchangeRateDate || null,
            g.shippingCost,
            g.importTax,
            g.estimatedDelivery,
            g.warranty,
            g.installationIncluded,
            g.containsStockItems,
            isUuidLike(g.purchaseOrderId) ? g.purchaseOrderId : null,
            g.poNumberSnapshot || null,
            g.shipmentRef || null,
            g.sortOrder,
            g.notes || null,
            g.shippingCostFc,
            g.importTaxPercent,
            g.transferFee,
            g.actualExchangeRate,
            g.shippingMethod || null,
          ],
        );

        const dbGroupId = gRow[0].id;
        groupIdMap[g.clientId] = dbGroupId;

        for (const p of g.parts) {
          const priceBeforeVat = Math.round(Number(p.unitCostThb) * (1 + Number(p.markupPercent) / 100) * 100) / 100;
          const vatAmount = Math.round((Number(p.unitPrice) - Number(p.unitCostThb) * (1 + Number(p.markupPercent) / 100)) * 100) / 100;
          const importTaxPercent = Number(p.importTaxPercent ?? 0);
          const importTaxAmount = Math.round(
            Number(p.unitPrice) * Number(p.qty) * importTaxPercent
          ) / 100;

          const pRow: { id: string }[] = await queryRunner.query(
            `INSERT INTO sales.quotation_external_parts (
              id, group_id, part_name, qty, unit,
              unit_cost, unit_cost_thb, markup_percent,
              price_before_vat, vat_rate, vat_amount, unit_price,
              unit_weight, has_stock_portion, stock_qty, sort_order,
              import_tax_percent, import_tax_amount
            ) VALUES (
              gen_random_uuid(), $1, $2, $3, $4,
              $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 
              $16, $17
            )
            RETURNING id`,
            [
              dbGroupId,
              p.partName,
              p.qty,
              p.unit,
              p.unitCost,
              p.unitCostThb,
              p.markupPercent,
              priceBeforeVat,
              7,
              vatAmount,
              p.unitPrice,
              p.unitWeight,
              p.hasStockPortion,
              p.stockQty,
              p.sortOrder,
              importTaxPercent,
              importTaxAmount,
            ],
          );

          partIdMap[p.clientId] = pRow[0].id;
        }
      }

      for (const line of built.lines) {
        await queryRunner.query(
          `INSERT INTO sales.quotation_lines (
          quotation_id, item_id, description, quantity, unit_price, sort_order,
          line_type, unit, brand, part_no,
          unit_cost, unit_cost_foreign, currency, exchange_rate, markup_percent,
          external_group_id, external_part_id, ctl_key, line_notes, price_includes_vat
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7::sales.quotation_line_type,$8,$9,$10,
          $11,$12,$13,$14,$15,$16,$17,$18,$19,$20
        )`,
          [
            quotationId,
            isUuidLike(line.itemId) ? line.itemId : null,
            line.description,
            line.quantity,
            line.unitPrice,
            line.sortOrder,
            line.lineType,
            line.unit,
            line.brand,
            line.partNo,
            line.unitCost,
            line.unitCostForeign,
            line.currency,
            line.exchangeRate,
            line.markupPercent,
            line.externalGroupClientId ? (groupIdMap[line.externalGroupClientId] ?? null) : null,
            line.externalPartClientId ? (partIdMap[line.externalPartClientId] ?? null) : null,
            line.ctlKey,
            line.lineNotes,
            line.priceIncludesVat,
          ],
        );
      }

      await queryRunner.commitTransaction();
      return { id: quotationId, number, status };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      rethrowDbError(err);
    } finally {
      await queryRunner.release();
    }
  }

  async replace(id: string, dto: CreateQuotationDto, userId: string): Promise<{ id: string; number: string; status: string }> {
    if (!dto.customerName || !dto.customerName.trim()) {
      throw new BadRequestException({ error: 'customerName is required' });
    }
    if (!dto.quotationDate) {
      throw new BadRequestException({ error: 'quotationDate is required' });
    }
    if (dto.clientId && !isUuidLike(dto.clientId)) {
      throw new BadRequestException({ error: 'valid clientId is required' });
    }

    const {
      issueDate,
      validUntil,
      ctlItems,
      built,
      partsSubtotal,
      shippingTotal,
      importTaxTotal,
      ctlTotal,
      discountValue,
      discountAmount,
      total,
    } = computeQuotationFields(dto);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const existing: { id: string; number: string; status: string }[] = await queryRunner.query(
        `SELECT id, number, status FROM sales.quotations WHERE id = $1 FOR UPDATE`,
        [id],
      );

      if (!existing[0]) {
        throw new NotFoundException({ error: 'Quotation not found' });
      }

      if (!isUuidLike(dto.companyId)) {
        throw new BadRequestException({ error: 'valid companyId is required' });
      }

      const companies: { id: string; is_active: boolean; code?: string | null }[] = await queryRunner.query(
        `SELECT id, is_active, code FROM core.companies WHERE id = $1`,
        [dto.companyId],
      );

      if (!companies[0] || !companies[0].is_active) {
        throw new BadRequestException({ error: 'Company not found or inactive' });
      }

      const { number, status } = existing[0];

      // claude_prompt.txt ("v186 -- Quotation Authorization & Editing
      // Workflow Refactor"): the row is already locked (FOR UPDATE, above)
      // by the time this check runs, so no concurrent transaction can flip
      // status out from under it between this check and the UPDATE below.
      // Only a Draft can ever be edited through this route, by ANY
      // authenticated user who passes the existing quotation access-scope
      // rules (sales.read's own domain/access_scope check -- there is no
      // finer per-row ownership scope in this schema) -- sales.update no
      // longer gates Draft editing at all. Every non-Draft status
      // (accepted included) is unconditionally immutable here; the only
      // way to change a non-Draft quotation's data is a Revision
      // (sales.revise, a separate endpoint).
      if (status !== 'draft') {
        if (status === 'accepted') {
          throw new ForbiddenException(
            'Quotation is accepted and cannot be modified',
            { errorCode: 'QUOTATION_ACCEPTED_IMMUTABLE' },
          );
        }
        throw new ForbiddenException(
          'Quotation is not a Draft and cannot be modified directly; create a Revision instead',
          { errorCode: 'QUOTATION_NOT_DRAFT_IMMUTABLE' },
        );
      }

      await this.permissionsService.assertPermission(userId, 'sales.read');
      await this.validateVesselProjectPair(queryRunner, dto.vesselId, dto.projectId);

      this.assertQuotationHasPartOrLabour(hasQuotationPart(dto), hasPricedCtlCostInPayload(dto));

      // The number's prefix follows the company (QTM/QTA/QTS), so a company change re-prefixes it
      const newNumber = await renumberForCompany(queryRunner, number, companies[0].code, id);

      await queryRunner.query(
        `UPDATE sales.quotations SET
   company_id = $2, number = $24,
   client_id = $3, customer_name = $4, issue_date = $5, valid_until = $6, subtotal = $7,
   discount_type = 'percent', discount_value = $8, tax_rate = $9,
   currency = $10, notes = $11, terms = $12, project_id = $13,
   description = $14, location = $15, parts_subtotal = $16,
   shipping_total = $17, import_tax_total = $18, ctl_total = $19,
   discount_amount = $20, total = $21, ctl_items = $22::jsonb,
   vessel_id = $23,
   external_groups = '[]'::jsonb, updated_at = now()
   WHERE id = $1`,
        [
          id,
          dto.companyId,
          isUuidLike(dto.clientId) ? dto.clientId : null,
          dto.customerName.trim(),
          issueDate,
          validUntil,
          partsSubtotal,
          discountValue,
          7,
          'THB',
          dto.note || null,
          dto.terms || null,
          isUuidLike(dto.projectId) ? dto.projectId : null,
          dto.description || null,
          dto.location || null,
          partsSubtotal,
          shippingTotal,
          importTaxTotal,
          ctlTotal,
          discountAmount,
          total,
          JSON.stringify(ctlItems),
          isUuidLike(dto.vesselId) ? dto.vesselId : null,
          newNumber,
        ],
      );

      // claude_prompt.txt ("CHANGE 1"), item 4: read BEFORE the delete
      // below, so each incoming group payload can be matched against what
      // it actually replaces -- replace() deletes every group row for
      // this quotation and reinserts them all with fresh ids on every
      // save (confirmed by reading this method, not assumed), so this
      // pre-delete snapshot is the only way to know "was this already an
      // existing group" at all; after the DELETE, that information is gone.
      const existingGroupsRows: { id: string; supplier_id: string | null; source_name: string }[] = await queryRunner.query(
        `SELECT id, supplier_id, source_name FROM sales.quotation_external_groups WHERE quotation_id = $1`,
        [id],
      );
      const existingGroupsById = new Map(existingGroupsRows.map((row) => [row.id, { supplier_id: row.supplier_id, source_name: row.source_name }]));

      await queryRunner.query(`DELETE FROM sales.quotation_lines WHERE quotation_id = $1`, [id]);
      await queryRunner.query(`DELETE FROM sales.quotation_external_groups WHERE quotation_id = $1`, [id]);

      const groupIdMap: Record<string, string> = {};
      const partIdMap: Record<string, string> = {};

      for (const g of built.groups) {
        // `g.clientId` is the payload's own `group.id` when it was already
        // a real, UUID-shaped id (quotation-build.util.ts's `ensureId()`
        // only generates a fresh random one when the payload's id was
        // absent/malformed) -- so a hit here means "this payload entry IS
        // an existing row for this quotation," and a miss means either a
        // brand-new group added during this edit, or a client id that
        // does not correspond to any row this quotation actually has.
        const existingGroup = existingGroupsById.get(g.clientId);
        const { supplierId, sourceName } = await this.resolveGroupSupplier(queryRunner, g, existingGroup);

        const gRow: { id: string }[] = await queryRunner.query(
          `INSERT INTO sales.quotation_external_groups (
            quotation_id, source_type, source_name, supplier_id, brand, country, currency,
            exchange_rate, buffer_percent, exchange_rate_date,
            shipping_cost, import_tax, estimated_delivery, warranty,
            installation_included, contains_stock_items, purchase_order_id,
            po_number_snapshot, shipment_ref, sort_order, notes,
            shipping_cost_fc, import_tax_percent, transfer_fee, actual_exchange_rate,
            shipping_method
            ) VALUES (
              $1, $2::sales.external_source_type, $3, $4, $5, $6, $7,
              $8, $9, $10, $11, $12, $13, $14, $15, $16,
              $17, $18, $19, $20, $21, $22, $23, $24, $25, $26
            )
            RETURNING id`,
          [
            id,
            g.sourceType,
            sourceName,
            supplierId,
            g.brand || null,
            g.country,
            g.currency,
            g.exchangeRate,
            g.bufferPercent ?? 5.5,
            g.exchangeRateDate || null,
            g.shippingCost,
            g.importTax,
            g.estimatedDelivery,
            g.warranty,
            g.installationIncluded,
            g.containsStockItems,
            isUuidLike(g.purchaseOrderId) ? g.purchaseOrderId : null,
            g.poNumberSnapshot || null,
            g.shipmentRef || null,
            g.sortOrder,
            g.notes || null,
            g.shippingCostFc,
            g.importTaxPercent,
            g.transferFee,
            g.actualExchangeRate,
            g.shippingMethod || null,
          ],
        );

        const dbGroupId = gRow[0].id;
        groupIdMap[g.clientId] = dbGroupId;

        for (const p of g.parts) {
          const priceBeforeVat = Math.round(Number(p.unitCostThb) * (1 + Number(p.markupPercent) / 100) * 100) / 100;
          const vatAmount = Math.round((Number(p.unitPrice) - Number(p.unitCostThb) * (1 + Number(p.markupPercent) / 100)) * 100) / 100;
          const importTaxPercent = Number(p.importTaxPercent ?? 0);
          const importTaxAmount = Math.round(
            Number(p.unitPrice) * Number(p.qty) * importTaxPercent
          ) / 100;

          const pRow: { id: string }[] = await queryRunner.query(
            `INSERT INTO sales.quotation_external_parts (
              id, group_id, part_name, qty, unit,
              unit_cost, unit_cost_thb, markup_percent,
              price_before_vat, vat_rate, vat_amount, unit_price,
              unit_weight, has_stock_portion, stock_qty, sort_order,
              import_tax_percent, import_tax_amount
            ) VALUES (
              gen_random_uuid(), $1, $2, $3, $4,
              $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
              $16, $17
            )
            RETURNING id`,
            [
              dbGroupId,
              p.partName,
              p.qty,
              p.unit,
              p.unitCost,
              p.unitCostThb,
              p.markupPercent,
              priceBeforeVat,
              7,
              vatAmount,
              p.unitPrice,
              p.unitWeight,
              p.hasStockPortion,
              p.stockQty,
              p.sortOrder,
              importTaxPercent,
              importTaxAmount,
            ],
          );


          partIdMap[p.clientId] = pRow[0].id;
        }
      }

      for (const line of built.lines) {
        await queryRunner.query(
          `INSERT INTO sales.quotation_lines (
          quotation_id, item_id, description, quantity, unit_price, sort_order,
          line_type, unit, brand, part_no,
          unit_cost, unit_cost_foreign, currency, exchange_rate, markup_percent,
          external_group_id, external_part_id, ctl_key, line_notes, price_includes_vat
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7::sales.quotation_line_type,$8,$9,$10,
          $11,$12,$13,$14,$15,$16,$17,$18,$19,$20
        )`,
          [
            id,
            isUuidLike(line.itemId) ? line.itemId : null,
            line.description,
            line.quantity,
            line.unitPrice,
            line.sortOrder,
            line.lineType,
            line.unit,
            line.brand,
            line.partNo,
            line.unitCost,
            line.unitCostForeign,
            line.currency,
            line.exchangeRate,
            line.markupPercent,
            line.externalGroupClientId ? (groupIdMap[line.externalGroupClientId] ?? null) : null,
            line.externalPartClientId ? (partIdMap[line.externalPartClientId] ?? null) : null,
            line.ctlKey,
            line.lineNotes,
            line.priceIncludesVat,
          ],
        );
      }

      await queryRunner.commitTransaction();
      return { id, number: newNumber, status };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      rethrowDbError(err);
    } finally {
      await queryRunner.release();
    }
  }
  async update(id: string, dto: UpdateQuotationDto, userId: string): Promise<Quotation | null> {
    if (dto.customerName !== undefined && (typeof dto.customerName !== 'string' || !dto.customerName.trim())) {
      throw new BadRequestException({ error: 'customerName is required' });
    }
    try {
      await this.dataSource.transaction(async (manager) => {
        // claude_prompt.txt ("v186"): lock and check before writing, same
        // pattern as replace() above -- only a Draft may be edited here,
        // by any user who passes the existing sales.read access-scope
        // check (no sales.update/sales.revise requirement); every other
        // status is unconditionally immutable through this route.
        const existing: { status: string }[] = await manager.query(
          `SELECT status FROM sales.quotations WHERE id = $1 FOR UPDATE`,
          [id],
        );
        if (!existing[0]) return;
        if (existing[0].status !== 'draft') {
          if (existing[0].status === 'accepted') {
            throw new ForbiddenException(
              'Quotation is accepted and cannot be modified',
              { errorCode: 'QUOTATION_ACCEPTED_IMMUTABLE' },
            );
          }
          throw new ForbiddenException(
            'Quotation is not a Draft and cannot be modified directly; create a Revision instead',
            { errorCode: 'QUOTATION_NOT_DRAFT_IMMUTABLE' },
          );
        }
        await this.permissionsService.assertPermission(userId, 'sales.read');
        await this.validateVesselProjectPair(manager, dto.vesselId, dto.projectId);

        await manager.getRepository(Quotation).update({ id }, {
          ...dto,
          ...(dto.customerName !== undefined ? { customerName: dto.customerName.trim() } : {}),
        });
      });
    } catch (err) {
      rethrowDbError(err);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    try {
      await this.quotationRepository.delete({ id });
    } catch (err) {
      rethrowDbError(err);
    }
  }

  // Implement -- Quotation Permissions & Accepted Immutability, §4: no
  // static @RequirePermission on this route anymore (see the controller).
  // The required code now depends on the requested target status, decided
  // here, where the current status is also known -- a static decorator
  // can only ever name one fixed code, which cannot express "approving
  // needs sales.approve, everything else needs sales.update."
  async updateStatus(
    id: string,
    status: string,
    userId: string,
  ): Promise<{ id: string; number: string; status: string; sent_at: Date | null; accepted_at: Date | null } | null> {
    const allowedStatuses = ['draft', 'sent', 'accepted', 'rejected', 'expired'];
    if (!allowedStatuses.includes(status)) {
      throw new BadRequestException({ error: 'Invalid quotation status' });
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const existing: { status: string }[] = await queryRunner.query(
        `SELECT status FROM sales.quotations WHERE id = $1 FOR UPDATE`,
        [id],
      );

      if (!existing[0]) {
        await queryRunner.rollbackTransaction();
        return null;
      }

      // Accepted, Rejected, and Expired are all terminal -- no permission,
      // and no target status (including re-requesting the same status),
      // moves any of them anywhere. Checked before the target is even
      // consulted, so a caller cannot bypass this by manipulating the
      // requested status value.
      if (existing[0].status === 'accepted') {
        throw new ForbiddenException(
          'Quotation is accepted and cannot change status',
          { errorCode: 'QUOTATION_ACCEPTED_IMMUTABLE' },
        );
      }
      if (existing[0].status === 'rejected' || existing[0].status === 'expired') {
        throw new ForbiddenException(
          'Quotation is not a Draft and cannot change status directly; create a Revision instead',
          { errorCode: 'QUOTATION_NOT_DRAFT_IMMUTABLE' },
        );
      }

      // Dynamic authorization: approving requires sales.approve; every
      // other permitted transition keeps the existing sales.update
      // requirement. Routed through the same centralized assertPermission
      // PermissionGuard itself now delegates to, so controller-level and
      // service-level checks stay consistent (same access-scope semantics
      // included).
      const requiredCode = status === 'accepted' ? 'sales.approve' : 'sales.update';
      await this.permissionsService.assertPermission(userId, requiredCode);

      const [rows]: [{ id: string; number: string; status: string; sent_at: Date | null; accepted_at: Date | null }[], number] =
        await queryRunner.query(
          `UPDATE sales.quotations
           SET
             status = $2::sales.quotation_status,
             sent_at = CASE
               WHEN $2::sales.quotation_status = 'sent' AND sent_at IS NULL THEN now()
               ELSE sent_at
             END,
             accepted_at = CASE
               WHEN $2::sales.quotation_status = 'accepted' AND accepted_at IS NULL THEN now()
               ELSE accepted_at
             END,
             -- Accepting starts payment / work tracking (PAYMENT_WORK_STATUS_SPEC §3.1)
             payment_status = CASE WHEN $2::sales.quotation_status = 'accepted' THEN 'unpaid' ELSE payment_status END,
             payment_status_updated_at = CASE WHEN $2::sales.quotation_status = 'accepted' THEN now() ELSE payment_status_updated_at END,
             payment_status_updated_by = CASE WHEN $2::sales.quotation_status = 'accepted' THEN $3::uuid ELSE payment_status_updated_by END,
             work_status = CASE WHEN $2::sales.quotation_status = 'accepted' THEN 'in_progress' ELSE work_status END,
             work_status_updated_at = CASE WHEN $2::sales.quotation_status = 'accepted' THEN now() ELSE work_status_updated_at END,
             work_status_updated_by = CASE WHEN $2::sales.quotation_status = 'accepted' THEN $3::uuid ELSE work_status_updated_by END,
             updated_at = now()
           WHERE id = $1
           RETURNING id, number, status, sent_at, accepted_at`,
          [id, status, userId],
        );

      if (!rows[0]) {
        await queryRunner.rollbackTransaction();
        return null;
      }

      await queryRunner.commitTransaction();
      return rows[0];
    } catch (err) {
      await queryRunner.rollbackTransaction();
      rethrowDbError(err);
    } finally {
      await queryRunner.release();
    }
  }

  // Payment status of an accepted quotation; locked once the job is completed or cancelled (sales.payment via the controller)
  async updatePaymentStatus(id: string, paymentStatus: string, userId: string): Promise<QuotationProgress | null> {
    if (!PAYMENT_STATUSES.includes(paymentStatus)) {
      throw new BadRequestException({ error: 'Invalid payment status', errorCode: 'INVALID_PAYMENT_STATUS' });
    }
    return this.changeProgress(id, (current) => {
      this.assertJobOpen(current);
      return {
        sql: `UPDATE sales.quotations
              SET payment_status = $2, payment_status_updated_at = now(), payment_status_updated_by = $3::uuid, updated_at = now()
              WHERE id = $1`,
        params: [id, paymentStatus, userId],
      };
    });
  }

  // Completes or cancels the job of an accepted quotation; both are final (sales.fulfill via the controller)
  async updateWorkStatus(id: string, workStatus: string, reason: string | undefined, userId: string): Promise<QuotationProgress | null> {
    if (workStatus !== 'completed' && workStatus !== 'cancelled') {
      throw new BadRequestException({ error: 'Invalid work status', errorCode: 'INVALID_WORK_STATUS' });
    }
    const trimmedReason = (reason ?? '').trim();
    if (workStatus === 'cancelled' && !trimmedReason) {
      throw new BadRequestException({ error: 'A cancel reason is required', errorCode: 'CANCEL_REASON_REQUIRED' });
    }
    if (trimmedReason.length > CANCEL_REASON_MAX_LENGTH) {
      throw new BadRequestException({
        error: `Cancel reason must be at most ${CANCEL_REASON_MAX_LENGTH} characters`,
        errorCode: 'CANCEL_REASON_TOO_LONG',
      });
    }
    return this.changeProgress(id, (current) => {
      this.assertJobOpen(current);
      if (workStatus === 'completed' && current.payment_status !== 'paid_in_full') {
        throw new ForbiddenException('The job can be completed only after it is paid in full', { errorCode: 'PAYMENT_NOT_COMPLETE' });
      }
      return {
        sql: `UPDATE sales.quotations
              SET work_status = $2, cancel_reason = $4, work_status_updated_at = now(), work_status_updated_by = $3::uuid, updated_at = now()
              WHERE id = $1`,
        params: [id, workStatus, userId, workStatus === 'cancelled' ? trimmedReason : null],
      };
    });
  }

  private assertJobOpen(current: { status: string; work_status: string | null }): void {
    if (current.status !== 'accepted') {
      throw new ForbiddenException('Payment and job status are available only after the quotation is accepted', {
        errorCode: 'QUOTATION_NOT_ACCEPTED',
      });
    }
    if (current.work_status !== 'in_progress') {
      throw new ForbiddenException('The job is already completed or cancelled and cannot change', { errorCode: 'WORK_STATUS_FINAL' });
    }
  }

  // Locks the row, lets `plan` validate the current state and build the UPDATE, then returns the fresh progress fields
  private async changeProgress(
    id: string,
    plan: (current: { status: string; payment_status: string | null; work_status: string | null }) => { sql: string; params: unknown[] },
  ): Promise<QuotationProgress | null> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const existing: { status: string; payment_status: string | null; work_status: string | null }[] = await queryRunner.query(
        `SELECT status, payment_status, work_status FROM sales.quotations WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!existing[0]) {
        await queryRunner.rollbackTransaction();
        return null;
      }
      const { sql, params } = plan(existing[0]);
      await queryRunner.query(sql, params);
      const rows: QuotationProgress[] = await queryRunner.query(
        `SELECT q.id, q.number, q.status, ${PROGRESS_COLUMNS}
         FROM sales.quotations q ${PROGRESS_JOINS}
         WHERE q.id = $1`,
        [id],
      );
      await queryRunner.commitTransaction();
      return rows[0] ?? null;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      rethrowDbError(err);
    } finally {
      await queryRunner.release();
    }
  }

  // claude_prompt.txt ("v186 -- Quotation Authorization & Editing Workflow
  // Refactor"): the ONLY way to change a non-Draft quotation's business
  // data. There was no existing Revision architecture in this codebase to
  // reuse (confirmed by reading the live schema directly before writing
  // this -- reported to the user, who approved migration
  // 1788532000000-QuotationRevisionLink adding the one column this method
  // needs) -- the copy logic below instead reuses create()'s own
  // insert shape as closely as possible, sourcing values from the
  // existing row/lines/groups/parts instead of a client DTO.
  async createRevision(
    sourceId: string,
    userId: string,
  ): Promise<{ id: string; number: string; status: string; revisedFromId: string }> {
    // 1 & 2: sales.revise is the only permission that can ever create a
    // Revision -- sales.update must never substitute for it. "Access to
    // the source quotation" reuses the same sales.read access-scope check
    // every other route in this controller already uses; there is no
    // finer per-row ownership scope in this schema. Checked before the
    // transaction opens -- a user who fails either check never even
    // reaches (or locks) the source row.
    await this.permissionsService.assertPermission(userId, 'sales.revise');
    await this.permissionsService.assertPermission(userId, 'sales.read');

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 3 & 4: locking the source row (FOR UPDATE) and reading its current
      // status happen together, atomically -- so "verify not Draft" below
      // is always checked against the authoritative, locked-in-place
      // status, immediately before this method does anything else. No
      // concurrent transaction can flip this row's status out from under
      // this check.
      const sourceRows: Record<string, unknown>[] = await queryRunner.query(
        `SELECT q.*, COALESCE(q.customer_name, c.name) AS effective_customer_name
         FROM sales.quotations q
         LEFT JOIN crm.clients c ON c.id = q.client_id
         WHERE q.id = $1 FOR UPDATE OF q`,
        [sourceId],
      );
      const source = sourceRows[0];

      if (!source) {
        throw new NotFoundException({ error: 'Quotation not found' });
      }

      if (source.status === 'draft') {
        throw new BadRequestException({
          error: 'Draft quotations can be edited directly; Revisions are only for non-Draft quotations',
        });
      }

      const companies: { code: string; is_active: boolean }[] = await queryRunner.query(
        `SELECT code, is_active FROM core.companies WHERE id = $1`,
        [source.company_id],
      );
      const company = companies[0];

      if (!company || !company.is_active) {
        throw new BadRequestException({ error: 'Source quotation company not found or inactive' });
      }

      // 7 & 8: fresh number/date via the exact same existing mechanisms
      // create() uses -- no separate "revision numbering" scheme.
      const issueDate = bangkokToday();
      const validUntil = addOneMonth(issueDate);
      const number = await generateQuotationNumber(queryRunner, issueDate, company.code);

      // 5, 6, 9: new row, applicable business fields copied from the
      // locked source, fresh id (DEFAULT gen_random_uuid()). Deliberately
      // NOT copied: id, number (own value instead), issue_date/valid_until
      // (own fresh values instead), status (always 'draft' -- 9), sent_at/
      // accepted_at (NULL -- approval/lifecycle metadata belongs only to
      // the quotation that actually went through it), converted_to_invoice_id
      // (NULL -- an invoice conversion is specific to the exact document
      // that was invoiced), created_at/updated_at (DB defaults), created_by
      // (the user creating this Revision, not the source's original
      // author). 10: revised_from_id = sourceId preserves the relationship.
      const inserted: { id: string }[] = await queryRunner.query(
        `INSERT INTO sales.quotations (
           number, client_id, issue_date, valid_until, status, subtotal,
           discount_type, discount_value, tax_rate, currency, notes, terms,
           project_id, vessel_id, description, location, parts_subtotal, shipping_total, import_tax_total,
           ctl_total, discount_amount, tax_amount, total, ctl_items, external_groups,
           created_by, company_id, revised_from_id, customer_name
         ) VALUES (
           $1,$2,$3,$4,'draft',$5,
           $6,$7,$8,$9,$10,$11,
           $12,$13,$14,$15,$16,$17,$18,
           $19,$20,$21,$22,$23::jsonb,'[]'::jsonb,
           $24,$25,$26,$27
         )
         RETURNING id`,
        [
          number,
          source.client_id,
          issueDate,
          validUntil,
          source.subtotal,
          source.discount_type,
          source.discount_value,
          source.tax_rate,
          source.currency,
          source.notes,
          source.terms,
          source.project_id,
          source.vessel_id,
          source.description,
          source.location,
          source.parts_subtotal,
          source.shipping_total,
          source.import_tax_total,
          source.ctl_total,
          source.discount_amount,
          0,
          source.total,
          JSON.stringify(source.ctl_items ?? []),
          userId,
          source.company_id,
          sourceId,
          source.effective_customer_name ?? source.customer_name ?? null,
        ],
      );

      const newQuotationId = inserted[0].id;

      // Data Copying: external groups/parts and line items, each with a
      // fresh identifier (gen_random_uuid()/DEFAULT) -- never the source's
      // own ids -- re-linked to the new quotation/group ids via a local
      // old-id -> new-id map, the same technique create()/replace() already
      // use for a client-supplied payload's own clientId references.
      const groups: Record<string, unknown>[] = await queryRunner.query(
        `SELECT * FROM sales.quotation_external_groups WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
        [sourceId],
      );
      const groupIds = groups.map((g) => g.id as string);
      const parts: Record<string, unknown>[] = groupIds.length
        ? await queryRunner.query(
          `SELECT * FROM sales.quotation_external_parts WHERE group_id = ANY($1::uuid[]) ORDER BY sort_order, created_at`,
          [groupIds],
        )
        : [];
      const lines: Record<string, unknown>[] = await queryRunner.query(
        `SELECT * FROM sales.quotation_lines WHERE quotation_id = $1 ORDER BY sort_order, created_at`,
        [sourceId],
      );

      const groupIdMap: Record<string, string> = {};
      const partIdMap: Record<string, string> = {};

      for (const g of groups) {
        // claude_prompt.txt ("CHANGE 1"), item 6 ("if any other code path
        // creates or copies external groups... change it only as far as
        // needed so it does not break"): a Revision is a straight copy of
        // the source quotation's groups, not a user creating a new one --
        // `supplier_id` is carried through unchanged, with no new
        // validation added here, exactly like every other column in this
        // same INSERT. Already present on `g` because the SELECT feeding
        // `groups` above is `SELECT *`; without this explicit column, it
        // would be silently dropped (NULL) on every Revision, severing the
        // supplier link this migration just added -- a real regression
        // requirement 6 asks to be caught, not a hypothetical one.
        const gRow: { id: string }[] = await queryRunner.query(
          `INSERT INTO sales.quotation_external_groups (
            quotation_id, source_type, source_name, supplier_id, brand, country, currency,
            exchange_rate, buffer_percent, exchange_rate_date,
            shipping_cost, import_tax, estimated_delivery, warranty,
            installation_included, contains_stock_items, purchase_order_id,
            po_number_snapshot, shipment_ref, sort_order, notes,
            shipping_cost_fc, import_tax_percent, transfer_fee, actual_exchange_rate,
            group_title, delivery_not_mentioned, shipping_method
          ) VALUES (
            $1, $2::sales.external_source_type, $3, $4, $5, $6, $7,
            $8, $9, $10, $11, $12, $13, $14, $15, $16,
            $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28
          )
          RETURNING id`,
          [
            newQuotationId,
            g.source_type,
            g.source_name,
            g.supplier_id,
            g.brand,
            g.country,
            g.currency,
            g.exchange_rate,
            g.buffer_percent,
            g.exchange_rate_date,
            g.shipping_cost,
            g.import_tax,
            g.estimated_delivery,
            g.warranty,
            g.installation_included,
            g.contains_stock_items,
            g.purchase_order_id,
            g.po_number_snapshot,
            g.shipment_ref,
            g.sort_order,
            g.notes,
            g.shipping_cost_fc,
            g.import_tax_percent,
            g.transfer_fee,
            g.actual_exchange_rate,
            g.group_title,
            g.delivery_not_mentioned,
            g.shipping_method ?? null,
          ],
        );

        groupIdMap[g.id as string] = gRow[0].id;
      }

      for (const p of parts) {
        const pRow: { id: string }[] = await queryRunner.query(
          `INSERT INTO sales.quotation_external_parts (
            id, group_id, part_name, qty, unit,
            unit_cost, unit_cost_thb, markup_percent,
            price_before_vat, vat_rate, vat_amount, unit_price,
            unit_weight, has_stock_portion, stock_qty, sort_order,
            import_tax_percent, import_tax_amount, transfer_fee, vat_percent, notes
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4,
            $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
            $16, $17, $18, $19, $20
          )
          RETURNING id`,
          [
            groupIdMap[p.group_id as string],
            p.part_name,
            p.qty,
            p.unit,
            p.unit_cost,
            p.unit_cost_thb,
            p.markup_percent,
            p.price_before_vat,
            p.vat_rate,
            p.vat_amount,
            p.unit_price,
            p.unit_weight,
            p.has_stock_portion,
            p.stock_qty,
            p.sort_order,
            p.import_tax_percent,
            p.import_tax_amount,
            p.transfer_fee,
            p.vat_percent,
            p.notes,
          ],
        );

        partIdMap[p.id as string] = pRow[0].id;
      }

      for (const line of lines) {
        await queryRunner.query(
          `INSERT INTO sales.quotation_lines (
            quotation_id, item_id, description, quantity, unit_price, sort_order,
            line_type, unit, brand, part_no,
            unit_cost, unit_cost_foreign, currency, exchange_rate, markup_percent,
            external_group_id, external_part_id, ctl_key, line_notes, price_includes_vat
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7::sales.quotation_line_type,$8,$9,$10,
            $11,$12,$13,$14,$15,$16,$17,$18,$19,$20
          )`,
          [
            newQuotationId,
            line.item_id,
            line.description,
            line.quantity,
            line.unit_price,
            line.sort_order,
            line.line_type,
            line.unit,
            line.brand,
            line.part_no,
            line.unit_cost,
            line.unit_cost_foreign,
            line.currency,
            line.exchange_rate,
            line.markup_percent,
            line.external_group_id ? (groupIdMap[line.external_group_id as string] ?? null) : null,
            line.external_part_id ? (partIdMap[line.external_part_id as string] ?? null) : null,
            line.ctl_key,
            line.line_notes,
            line.price_includes_vat,
          ],
        );
      }

      // 11: the source row itself is never written to anywhere above --
      // only ever SELECTed (under lock, to keep it from changing mid-copy).
      // Its own history/approval metadata (sent_at/accepted_at) and status
      // are completely untouched by creating a Revision from it.
      await queryRunner.commitTransaction();
      return { id: newQuotationId, number, status: 'draft', revisedFromId: sourceId };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      rethrowDbError(err);
    } finally {
      await queryRunner.release();
    }
  }
}
