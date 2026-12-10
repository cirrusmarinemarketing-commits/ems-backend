import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: maps to the Round 1 inventory.returns
// (1788538000000-InventoryRedesignRequests). Same request_status enum as
// Requisition/Sale (pending/approved/rejected/expired, no 'cancelled'
// value at all). Return requests never reserve stock, so there is no
// reservation-release concern on this one -- only requisitions/sales.
import { RequisitionStatus } from '../../requisitions/entities/requisition.entity';

// Re-exported under this entity's own name for readability at call
// sites (returns.service.ts etc.) -- same underlying enum/DB type as
// Requisition/Sale, not a second definition.
export const ReturnStatus = RequisitionStatus;
export type ReturnStatus = RequisitionStatus;

@Entity({ name: 'returns', schema: 'inventory' })
export class Return {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'returned_by', type: 'uuid' })
  returnedBy: string;

  // claude_prompt.txt ("Round 7"), Task 7: not a @Column, see
  // requisition.entity.ts's requestedByName for the same convention.
  returnedByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as returnedByName above.
  returnedByNickname: string | null;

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

  @Column({ name: 'evidence_image_path', type: 'text', nullable: true })
  evidenceImagePath: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
  // Implementation (Phase 1)"): maps to
  // 1796186000000-InventoryDocumentFieldsV232. Plain descriptive fields,
  // unrelated to returnedBy (above), which remains the only JWT-derived
  // identity column on this entity. actualReturnDate is `date`, not
  // `timestamptz` -- a calendar date, matching this project's own
  // established convention (see requisition.entity.ts's
  // expectedReturnDate).
  @Column({ name: 'returner_name', type: 'text', nullable: true })
  returnerName: string | null;

  @Column({ name: 'actual_return_date', type: 'date', nullable: true })
  actualReturnDate: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string | null;
}
