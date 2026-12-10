import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 2: Backend for the new Cirrus inventory
// design"), Step 2/4: maps to the Round 1 inventory.lots
// (1788536000000-InventoryRedesignLotsAndReceiving) -- "1 receiving
// document = 1 lot. The PO number is used as the lot number." No status/
// approval column: "Receiving needs no approval, but the person who did
// it must be recorded" (receivedBy).
//
// claude_prompt.txt ("Round 10: Lots and suppliers"): lotNo is now
// system-generated (database DEFAULT, see
// 1788540000000-InventoryLotsAndSuppliers) -- never set by the
// application. poNumber/supplierId/updatedBy/updatedAt added; the old
// free-text supplier column is gone. supplierName/receiverName/
// editorName/remainingQuantity are not @Column -- never persisted, only
// ever filled in by ItemLotsService after a find (same convention
// requisition.entity.ts's own requestedByName already uses).
@Entity({ name: 'lots', schema: 'inventory' })
export class Lot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'lot_no', type: 'text' })
  lotNo: string;

  @Column({ name: 'po_number', type: 'text' })
  poNumber: string;

  @Column({ name: 'supplier_id', type: 'uuid', nullable: true })
  supplierId: string | null;

  supplierName: string | null;

  @Column({ name: 'received_by', type: 'uuid' })
  receivedBy: string;

  receiverName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as receiverName above.
  receiverNickname: string | null;

  @Column({ name: 'received_at', type: 'timestamptz' })
  receivedAt: Date;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'image_path', type: 'text', nullable: true })
  imagePath: string | null;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  editorName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as editorName above.
  editorNickname: string | null;

  @Column({ name: 'updated_at', type: 'timestamptz', nullable: true })
  updatedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
