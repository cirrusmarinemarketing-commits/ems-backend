import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 1: maps to the Round 1 inventory.return_lines.
// requisitionLineId, not partId -- a return is always against a specific
// previously-issued requisition line, which is where the return-policy
// (full/partial/none) and cumulative-quantity checks are evaluated, at
// approval time, by the existing Round 1 trigger
// (inventory.returns_on_status_change). "The returner's own requisitions"
// is enforced at insert time by another existing Round 1 trigger
// (inventory.return_lines_check_ownership) -- not duplicated here.
export enum ReturnLineCondition {
  GOOD = 'good',
  DAMAGED = 'damaged',
  LOST = 'lost',
}

@Entity({ name: 'return_lines', schema: 'inventory' })
export class ReturnLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'return_id', type: 'uuid' })
  returnId: string;

  @Column({ name: 'requisition_line_id', type: 'uuid' })
  requisitionLineId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  // claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
  // Workflow Implementation"), Part 2.1: maps to
  // 1796187000000-ReturnConditionAndDamagedItems. Defaults to 'good' at
  // the database level -- every historical row (and every existing
  // client that omits this field) preserves this table's own
  // pre-existing behavior exactly. The actual stock-restoration
  // consequence of 'damaged'/'lost' lives in the database trigger
  // (inventory.returns_on_status_change), not here -- this column is
  // only ever read by that trigger and reported back on GET responses.
  @Column({
    type: 'enum',
    enum: ReturnLineCondition,
    enumName: 'return_line_condition',
    default: ReturnLineCondition.GOOD,
  })
  condition: ReturnLineCondition;

  // Required, at both the DTO and database level (CHECK constraint
  // return_lines_damaged_requires_remark), only when condition =
  // 'damaged' -- enforced in two places deliberately (defense in depth,
  // matching this project's own established pattern of also enforcing
  // approval-immutability rules at the database level, not only in the
  // API).
  @Column({ name: 'remark', type: 'text', nullable: true })
  remark: string | null;
}
