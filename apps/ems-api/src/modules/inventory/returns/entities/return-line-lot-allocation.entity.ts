import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("EMS Backend -- Issue 1 Phase 2: Return Workflow
// Implementation"): maps to 1796195000000-ReturnWorkflowPhase2's
// inventory.return_line_lot_allocations. One row per (Return Line,
// original issue stock_ledger row) pairing -- created only by the
// database trigger (inventory.returns_on_status_change) at Return
// approval time, via its own automatic FIFO allocation; never created by
// application code directly, matching the DamagedItem entity's own
// "trigger-created, never application-created" convention. Append-only
// at the database level (trg_return_line_lot_allocations_append_only),
// same posture as StockLedger.
@Entity({ name: 'return_line_lot_allocations', schema: 'inventory' })
export class ReturnLineLotAllocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'return_line_id', type: 'uuid' })
  returnLineId: string;

  // The original negative Requisition issue row in inventory.stock_ledger
  // this allocation's quantity was taken from.
  @Column({ name: 'source_issue_ledger_id', type: 'uuid' })
  sourceIssueLedgerId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
