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
export enum RequisitionStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

@Entity({ name: 'requisitions', schema: 'inventory' })
export class Requisition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'requested_by', type: 'uuid' })
  requestedBy: string;

  // claude_prompt.txt ("Round 7"), Task 7: not a @Column -- never
  // persisted, only ever filled in by RequisitionsService after a find,
  // via attachUserNames() (same convention expense-claim.entity.ts's own
  // submitterName already uses).
  requestedByName: string | null;

  @Column({
    type: 'enum',
    enum: RequisitionStatus,
    enumName: 'request_status',
  })
  status: RequisitionStatus;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  reviewedByName: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'evidence_image_path', type: 'text', nullable: true })
  evidenceImagePath: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
