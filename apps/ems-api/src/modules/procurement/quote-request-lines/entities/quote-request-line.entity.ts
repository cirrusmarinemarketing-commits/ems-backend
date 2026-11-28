import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to procurement.quote_request_lines in database/schema.sql. No child
// created_by/updated_at -- scoped entirely through quote_request_id. No
// generated total column either (target_price is optional line-level
// guidance, not a computed line total like the other line tables).
@Entity({ name: 'quote_request_lines', schema: 'procurement' })
export class QuoteRequestLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'quote_request_id', type: 'uuid' })
  quoteRequestId: string;

  @Column({ name: 'item_id', type: 'uuid', nullable: true })
  itemId: string | null;

  @Column({ name: 'description', type: 'text' })
  description: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'unit', type: 'text' })
  unit: string;

  @Column({ name: 'target_price', type: 'numeric', precision: 14, scale: 2, nullable: true })
  targetPrice: string | null;
}
