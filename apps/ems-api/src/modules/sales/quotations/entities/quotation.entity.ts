import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'quotations', schema: 'sales' })
export class Quotation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'number', type: 'text' })
  number: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'customer_name', type: 'text', nullable: true })
  customerName: string | null;

  @Column({ name: 'issue_date', type: 'date' })
  issueDate: string;

  @Column({ name: 'valid_until', type: 'date', nullable: true })
  validUntil: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'subtotal', type: 'numeric', precision: 14, scale: 2 })
  subtotal: string;

  @Column({ name: 'discount_type', type: 'varchar', nullable: true })
  discountType: string | null;

  @Column({ name: 'discount_value', type: 'numeric', precision: 14, scale: 2, nullable: true })
  discountValue: string | null;

  @Column({ name: 'tax_rate', type: 'numeric', precision: 5, scale: 2, nullable: true })
  taxRate: string | null;

  @Column({ name: 'discount_amount', type: 'numeric', precision: 14, scale: 2, nullable: true })
  discountAmount: string | null;

  @Column({ name: 'tax_amount', type: 'numeric', precision: 14, scale: 2, nullable: true })
  taxAmount: string | null;

  @Column({ name: 'total', type: 'numeric', precision: 14, scale: 2, nullable: true })
  total: string | null;

  @Column({ name: 'currency', type: 'char', length: 3 })
  currency: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'terms', type: 'text', nullable: true })
  terms: string | null;

  @Column({ name: 'converted_to_invoice_id', type: 'uuid', nullable: true })
  convertedToInvoiceId: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  // claude_prompt.txt ("Link Quotations to Vessel + Project-of-that-Vessel"),
  // migration 1788545000000-QuotationVessel: which Vessel this QT belongs
  // to. Stored alongside projectId (both kept; see that task's own
  // decisions) -- NULL for every quotation that existed before this column.
  @Column({ name: 'vessel_id', type: 'uuid', nullable: true })
  vesselId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @Column({ name: 'external_groups', type: 'jsonb', default: () => "'[]'::jsonb" })
  externalGroups: unknown[];

  @Column({ name: 'ctl_items', type: 'jsonb', default: () => "'[]'::jsonb" })
  ctlItems: unknown[];

  @Column({ name: 'parts_subtotal', type: 'numeric', precision: 14, scale: 2, default: 0 })
  partsSubtotal: string;

  @Column({ name: 'shipping_total', type: 'numeric', precision: 14, scale: 2, default: 0 })
  shippingTotal: string;

  @Column({ name: 'import_tax_total', type: 'numeric', precision: 14, scale: 2, default: 0 })
  importTaxTotal: string;

  @Column({ name: 'ctl_total', type: 'numeric', precision: 14, scale: 2, default: 0 })
  ctlTotal: string;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @Column({ name: 'accepted_at', type: 'timestamptz', nullable: true })
  acceptedAt: Date | null;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'location', type: 'text', nullable: true })
  location: string | null;

  @Column({ name: 'company_id', type: 'uuid', nullable: true })
  companyId: string | null;

  // claude_prompt.txt ("v186 -- Quotation Authorization & Editing Workflow
  // Refactor"), migration 1788532000000-QuotationRevisionLink: the source
  // quotation this row is a Revision of, if any. NULL for every quotation
  // that isn't itself a Revision.
  @Column({ name: 'revised_from_id', type: 'uuid', nullable: true })
  revisedFromId: string | null;

}
