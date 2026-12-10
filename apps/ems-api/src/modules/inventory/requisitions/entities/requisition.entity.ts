import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.requisitions
// (1788538000000-InventoryRedesignRequests) -- a much simpler lifecycle
// than before: no draft/submit/issue stages. A requisition is created
// directly as 'pending' (reserving stock by FIFO immediately, via the
// requisition_lines insert trigger) and is only ever approved, rejected,
// or expired -- "a request lives for 24 hours... approving after expiry
// must be impossible" (enforced at the database level by the Round 1
// approval trigger, not here) and "the requester cannot cancel it
// manually" (there is deliberately no 'cancelled' status value at all).
// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2 Finalization &
// Integration"), Section 2: CANCELLED was added to this shared enum (and
// to the underlying inventory.request_status DB type, see
// 1796196000000-ReturnStatusCancelledEnum.ts) so a Return's own creator
// can withdraw their pending Return. This enum is shared at the database
// level across Requisition/Sale/Return (all three columns are
// inventory.request_status); adding the value is additive to all three,
// but only ReturnsService ever produces it -- the comment immediately
// above ("the requester cannot cancel it manually... deliberately no
// 'cancelled' status value") remains true for Requisitions in practice:
// nothing in RequisitionsService was changed, and no requisition code
// path sets this value. Sale is likewise unaffected.
export enum RequisitionStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

@Entity({ name: 'requisitions', schema: 'inventory' })
export class Requisition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Optional document-level link; the database FK uses ON DELETE SET NULL,
  // so deleting a Work Order keeps this Requisition and its lines intact.
  @Column({ name: 'work_order_id', type: 'uuid', nullable: true })
  workOrderId: string | null;

  @Column({ name: 'requested_by', type: 'uuid' })
  requestedBy: string;

  // claude_prompt.txt ("Round 7"), Task 7: not a @Column -- never
  // persisted, only ever filled in by RequisitionsService after a find,
  // via attachUserNames() (same convention expense-claim.entity.ts's own
  // submitterName already uses).
  requestedByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as requestedByName above.
  requestedByNickname: string | null;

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

  // claude_prompt.txt ("v232 -- Inventory Requisition Expected Return
  // Date"): a plain calendar date, matching this project's own
  // established convention for date-only fields (date, not timestamptz)
  // -- see 1796184000000-RequisitionExpectedReturnDate.ts. Optional:
  // every existing requisition, and every caller that never sends it,
  // is unaffected.
  @Column({ name: 'expected_return_date', type: 'date', nullable: true })
  expectedReturnDate: string | null;

  // claude_prompt.txt ("EMS Backend -- v232 Inventory Fields
  // Implementation (Phase 1)"): maps to
  // 1796186000000-InventoryDocumentFieldsV232. Plain descriptive fields,
  // unrelated to requestedBy (above), which remains the only
  // JWT-derived identity column on this entity.
  @Column({ name: 'borrower_name', type: 'text', nullable: true })
  borrowerName: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string | null;
}
