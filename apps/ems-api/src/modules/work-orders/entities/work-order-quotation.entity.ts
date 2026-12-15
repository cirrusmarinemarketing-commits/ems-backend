import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to operations.work_order_quotations (migration
// 1796200000000-WorkOrderQuotations) -- the work_order<->sales.quotations
// many-to-many link table. UNIQUE(work_order_id, quotation_id) and both
// ON DELETE CASCADE FKs are enforced at the DB level; no updated_at column
// exists (a pure link row is never edited in place, only inserted or
// deleted) -- same flat-entity shape as the most recent precedent for a
// link table with no data of its own, SupplierBrand.
@Entity({ name: 'work_order_quotations', schema: 'operations' })
export class WorkOrderQuotation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'work_order_id', type: 'uuid' })
  workOrderId: string;

  @Column({ name: 'quotation_id', type: 'uuid' })
  quotationId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
