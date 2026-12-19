import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { RequisitionStatus } from '../../requisitions/entities/requisition.entity';

// Re-exported under this entity's own name for readability at call
// sites (sales.service.ts etc.) -- same underlying enum/DB type as
// Requisition/Return, not a second definition.
export const SaleStatus = RequisitionStatus;
export type SaleStatus = RequisitionStatus;

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: maps to the Round 1 inventory.sales. Same
// request_status enum as Requisition/Return. customerName/vesselName are
// exactly what the Round 1 schema already stores -- vesselName nullable
// (the "customer has no vessel" default is a frontend concern, out of
// scope here; a null/omitted value at the API level already means
// exactly that).
@Entity({ name: 'sales', schema: 'inventory' })
export class Sale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  // claude_prompt.txt ("Round 7"), Task 7: not a @Column, see
  // requisition.entity.ts's requestedByName for the same convention.
  createdByName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as createdByName above.
  createdByNickname: string | null;

  @Column({ name: 'customer_name', type: 'text' })
  customerName: string;

  @Column({ name: 'vessel_name', type: 'text', nullable: true })
  vesselName: string | null;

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
  // 1796186000000-InventoryDocumentFieldsV232. note is a separate
  // column from vesselName (above) -- deliberately independent, per
  // that task's own explicit requirement not to map note to vesselName.
  @Column({ name: 'customer_phone', type: 'text', nullable: true })
  customerPhone: string | null;

  @Column({ name: 'customer_tax_id', type: 'text', nullable: true })
  customerTaxId: string | null;

  @Column({ name: 'customer_address', type: 'text', nullable: true })
  customerAddress: string | null;

  @Column({ name: 'payment_method', type: 'text', nullable: true })
  paymentMethod: string | null;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string | null;

  // claude_prompt.txt ("Align stock_invoices with the stock-system form,
  // add invoice routes and permissions in ems-backend, hide invoice sales
  // from the Approval Center"), section 4: "add the minimum to the
  // GET /inventory/sales response so the frontend can tell which sales
  // belong to an invoice ... a nullable invoice reference derived from
  // stock_invoices.invoices.sale_id." Not a @Column -- stock_invoices is a
  // different schema with no FK pointing back at inventory.sales; filled
  // in read-only by SalesService from a separate query, same pattern as
  // createdByName/reviewedByName above.
  invoiceId: string | null;
}
