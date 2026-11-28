import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to procurement.supplier_quote_lines in database/schema.sql. No child
// created_by/updated_at -- scoped through supplier_quote_id. total is a
// GENERATED ALWAYS AS (quantity * unit_price) STORED column; every write
// here re-fires procurement.supplier_quote_lines_after_change, keeping the
// parent supplier_quotes.subtotal correct (see supplier-quotes module).
@Entity({ name: 'supplier_quote_lines', schema: 'procurement' })
export class SupplierQuoteLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'supplier_quote_id', type: 'uuid' })
  supplierQuoteId: string;

  @Column({ name: 'quote_request_line_id', type: 'uuid', nullable: true })
  quoteRequestLineId: string | null;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'unit', type: 'text' })
  unit: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2 })
  unitPrice: string;

  @Column({ name: 'total', type: 'numeric', precision: 14, scale: 2 })
  total: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;
}
