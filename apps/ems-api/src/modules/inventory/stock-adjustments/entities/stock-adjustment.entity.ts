import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { RequisitionStatus } from '../../requisitions/entities/requisition.entity';

// Re-exported under this entity's own name, same convention as
// sale.entity.ts's SaleStatus / return.entity.ts's ReturnStatus -- same
// underlying inventory.request_status enum/DB type, not a second one.
export const AdjustmentStatus = RequisitionStatus;
export type AdjustmentStatus = RequisitionStatus;

// claude_prompt.txt ("Implement stock increase support in the existing
// Inventory Stock Adjustments feature"), requirement 1: an explicit
// direction, distinct from `status` above (status is the approval
// lifecycle; direction is which way the quantity moves once approved).
// Maps to the new `inventory.stock_adjustment_direction` DB enum
// (migration 1796205000000-StockAdjustmentDirection). Lowercase string
// values, same convention as RequisitionStatus above.
export enum AdjustmentDirection {
  INCREASE = 'increase',
  DECREASE = 'decrease',
}

// claude_prompt.txt ("Round 11: Stock adjustments"), Task 1: maps to
// inventory.stock_adjustments (1788541000000-InventoryStockAdjustments).
// Same header shape as Requisition (status, created by and time, expiry,
// evidence image, reviewed_by/reviewed_at), plus `reason` (required),
// which requisitions don't have.
@Entity({ name: 'stock_adjustments', schema: 'inventory' })
export class StockAdjustment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  // Not a @Column -- see requisition.entity.ts's requestedByName for the
  // same convention.
  createdByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as createdByName above.
  createdByNickname: string | null;

  @Column({
    type: 'enum',
    enum: RequisitionStatus,
    enumName: 'request_status',
  })
  status: RequisitionStatus;

  // requirement 2 ("preserve ... existing API compatibility where
  // practical") + requirement 9 ("return sufficient direction/type
  // information in the existing API responses"): defaults to DECREASE at
  // the DB level (column default 'decrease') so that every pre-existing
  // caller/test that has never supplied a direction (because the field
  // did not exist before this round) keeps producing exactly the
  // reduction behavior it always has, with no migration-time backfill
  // ambiguity for historical rows either. Surfaces automatically on every
  // existing findAll()/findOne()/create() response -- no extra service
  // code needed, since those methods already return the full entity row.
  @Column({
    name: 'direction',
    type: 'enum',
    enum: AdjustmentDirection,
    enumName: 'stock_adjustment_direction',
    default: AdjustmentDirection.DECREASE,
  })
  direction: AdjustmentDirection;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  reviewedByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as reviewedByName above.
  reviewedByNickname: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reason', type: 'text' })
  reason: string;

  @Column({ name: 'evidence_image_path', type: 'text', nullable: true })
  evidenceImagePath: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
