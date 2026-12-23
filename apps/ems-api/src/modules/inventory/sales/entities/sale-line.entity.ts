import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// claude_prompt.txt ("Round 3: Returns, Sales, Dashboard, and
// expiry-on-read"), Task 2: maps to the Round 1 inventory.sale_lines.
// originalPrice is the master price at request time; soldPrice defaults
// to it when not explicitly overridden ("sold price (equal if
// unchanged)"). lineTotal is a database-generated column
// (quantity * sold_price, STORED) -- read-only here, never written.
@Entity({ name: 'sale_lines', schema: 'inventory' })
export class SaleLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sale_id', type: 'uuid' })
  saleId: string;

  @Column({ name: 'part_id', type: 'uuid' })
  partId: string;

  @Column({ name: 'quantity', type: 'numeric', precision: 12, scale: 3 })
  quantity: string;

  @Column({ name: 'original_price', type: 'numeric', precision: 14, scale: 2 })
  originalPrice: string;

  @Column({ name: 'sold_price', type: 'numeric', precision: 14, scale: 2 })
  soldPrice: string;

  @Column({ name: 'line_total', type: 'numeric', precision: 14, scale: 2, insert: false, update: false })
  lineTotal: string;

  @Column({ name: 'discount_percent', type: 'numeric', precision: 5, scale: 2, nullable: true })
  discountPercent: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  // Read-only values attached by SalesService from v_sale_line_totals, not columns.
  lineDiscountAmount?: string;
  lineNet?: string;
}
