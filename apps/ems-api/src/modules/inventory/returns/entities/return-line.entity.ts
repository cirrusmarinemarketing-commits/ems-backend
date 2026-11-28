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
}
