import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { RequisitionStatus } from '../../requisitions/entities/requisition.entity';

// Re-exported under this entity's own name, same convention as
// sale.entity.ts's SaleStatus / return.entity.ts's ReturnStatus -- same
// underlying inventory.request_status enum/DB type, not a second one.
export const AdjustmentStatus = RequisitionStatus;
export type AdjustmentStatus = RequisitionStatus;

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
