import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to operations.job_parts in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'job_parts', schema: 'operations' })
export class JobPart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'work_order_id', type: 'uuid', nullable: true })
  workOrderId: string | null;

  @Column({ name: 'technician_report_id', type: 'uuid', nullable: true })
  technicianReportId: string | null;

  // [Session-scoped job parts] Which hr.work_sessions this line was
  // requested/issued during -- set automatically at create() time when
  // the creator currently has an ACTIVE session on the same Work Order
  // (JobPartService.create()), or explicitly when the caller already
  // knows the exact session (e.g. the report page adding a part after
  // checkout, when there's no longer an active session to auto-detect).
  // Nullable/ON DELETE SET NULL, NOT backfilled (1788502000000-
  // JobPartWorkSession) -- additive alongside technicianReportId, never a
  // replacement for it.
  @Column({ name: 'work_session_id', type: 'uuid', nullable: true })
  workSessionId: string | null;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId: string | null;

  @Column({ name: 'part_name', type: 'text' })
  partName: string;

  @Column({ name: 'part_no', type: 'text', nullable: true })
  partNo: string | null;

  @Column({ name: 'unit', type: 'text' })
  unit: string;

  @Column({ name: 'source', type: 'varchar' })
  source: string;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'quantity_planned', type: 'numeric', precision: 12, scale: 3, nullable: true })
  quantityPlanned: string | null;

  @Column({ name: 'quantity_requested', type: 'numeric', precision: 12, scale: 3 })
  quantityRequested: string;

  @Column({ name: 'quantity_issued', type: 'numeric', precision: 12, scale: 3 })
  quantityIssued: string;

  @Column({ name: 'quantity_used', type: 'numeric', precision: 12, scale: 3 })
  quantityUsed: string;

  @Column({ name: 'quantity_returned', type: 'numeric', precision: 12, scale: 3 })
  quantityReturned: string;

  @Column({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2 })
  unitCost: string;

  @Column({ name: 'unit_sell_price', type: 'numeric', precision: 14, scale: 2 })
  unitSellPrice: string;

  @Column({ name: 'total_cost', type: 'numeric', precision: 14, scale: 2, nullable: true })
  totalCost: string | null;

  @Column({ name: 'total_customer_price', type: 'numeric', precision: 14, scale: 2, nullable: true })
  totalCustomerPrice: string | null;

  @Column({ name: 'requested_by', type: 'uuid', nullable: true })
  requestedBy: string | null;

  @Column({ name: 'issued_by', type: 'uuid', nullable: true })
  issuedBy: string | null;

  // [v64 — Job Parts Stock Integration] The warehouse this line's stock
  // came from (Issue) / goes back to (Return) -- nullable/ON DELETE SET
  // NULL (1788501000000-JobPartWarehouseIntegration), NOT backfilled: a
  // row from before this column existed stays NULL forever, never
  // guessed. Set once, at Issue time (JobPartService.issue()); Return
  // reuses the same value automatically rather than asking the caller to
  // pick again (physically returning to a different warehouse than it
  // was issued from would be a transfer, not a return). This is what lets
  // operations.job_parts_stock_movement() carry a real warehouse_id onto
  // the inventory.stock_ledger row it inserts, which is in turn what lets
  // inventory.sync_stock_balance() actually update
  // inventory.stock_balances -- see that trigger's own guard.
  @Column({ name: 'warehouse_id', type: 'uuid', nullable: true })
  warehouseId: string | null;

  @Column({ name: 'requested_at', type: 'timestamptz', nullable: true })
  requestedAt: Date | null;

  @Column({ name: 'issued_at', type: 'timestamptz', nullable: true })
  issuedAt: Date | null;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @Column({ name: 'returned_at', type: 'timestamptz', nullable: true })
  returnedAt: Date | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  // [One user column per person link] issued_by_team_member_id was
  // dropped -- JobPartService.issue()/return() always resolved it from
  // the SAME authenticated caller as issuedBy (TeamMemberService.
  // findByUserId(user.id).id === user.id post-core.users-merge), so it
  // never actually carried information issuedBy didn't already have; see
  // PROGRESS_LOG.md v30. Kept as a computed alias of issuedBy so the JSON
  // response shape is unchanged.
  get issuedByTeamMemberId(): string | null {
    return this.issuedBy;
  }

  toJSON() {
    return {
      id: this.id,
      workOrderId: this.workOrderId,
      technicianReportId: this.technicianReportId,
      workSessionId: this.workSessionId,
      itemId: this.itemId,
      partName: this.partName,
      partNo: this.partNo,
      unit: this.unit,
      source: this.source,
      status: this.status,
      quantityPlanned: this.quantityPlanned,
      quantityRequested: this.quantityRequested,
      quantityIssued: this.quantityIssued,
      quantityUsed: this.quantityUsed,
      quantityReturned: this.quantityReturned,
      unitCost: this.unitCost,
      unitSellPrice: this.unitSellPrice,
      totalCost: this.totalCost,
      totalCustomerPrice: this.totalCustomerPrice,
      requestedBy: this.requestedBy,
      issuedBy: this.issuedBy,
      issuedByTeamMemberId: this.issuedByTeamMemberId,
      warehouseId: this.warehouseId,
      requestedAt: this.requestedAt,
      issuedAt: this.issuedAt,
      usedAt: this.usedAt,
      returnedAt: this.returnedAt,
      notes: this.notes,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      createdBy: this.createdBy,
    };
  }
}
