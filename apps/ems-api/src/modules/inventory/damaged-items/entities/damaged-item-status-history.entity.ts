import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { DamagedItemStatus } from './damaged-item.entity';

// claude_prompt.txt ("v232 -- Phase 1 Verification + Phase 2 Backend
// Workflow Implementation"), Part 2.2: "Preserve the item's history,
// including the original damaged remark and subsequent status
// changes" / "Record who performed each status change and when it
// occurred." One row per transition -- the initial 'damaged' creation
// (from_status NULL) and every later markGood()/deactivate() call, each
// with its own actor and timestamp. Append-only in practice (nothing in
// this codebase ever updates or deletes a row here), though no database
// trigger enforces that the way inventory.stock_ledger's own
// insert-only trigger does -- not added here since this task's own
// scope is the damaged-item lifecycle itself, not a new append-only
// enforcement mechanism for its audit trail.
@Entity({ name: 'damaged_item_status_history', schema: 'inventory' })
export class DamagedItemStatusHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'damaged_item_id', type: 'uuid' })
  damagedItemId: string;

  @Column({
    name: 'from_status',
    type: 'enum',
    enum: DamagedItemStatus,
    enumName: 'damaged_item_status',
    nullable: true,
  })
  fromStatus: DamagedItemStatus | null;

  @Column({
    name: 'to_status',
    type: 'enum',
    enum: DamagedItemStatus,
    enumName: 'damaged_item_status',
  })
  toStatus: DamagedItemStatus;

  @Column({ name: 'changed_by', type: 'uuid' })
  changedBy: string;

  changedByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as changedByName above.
  changedByNickname: string | null;

  @Column({ name: 'changed_at', type: 'timestamptz' })
  changedAt: Date;
}
